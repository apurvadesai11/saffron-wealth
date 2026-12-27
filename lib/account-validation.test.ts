import { describe, it, expect } from "vitest";
import {
  validateAccountName,
  validateInstitution,
  validateBalance,
  validateAccountType,
  validateAppreciationRatePct,
  parseCreateAccountBody,
  parseUpdateAccountBody,
  parseReorderAccountsBody,
} from "./account-validation";

describe("validateAccountName", () => {
  it("requires a non-empty name", () => {
    expect(validateAccountName("")?.field).toBe("name");
    expect(validateAccountName("   ")?.field).toBe("name");
  });
  it("rejects names over 80 chars", () => {
    expect(validateAccountName("x".repeat(81))?.field).toBe("name");
  });
  it("accepts a valid name", () => {
    expect(validateAccountName("Fidelity Brokerage")).toBeNull();
  });
});

describe("validateInstitution", () => {
  it("treats empty/whitespace as valid (optional)", () => {
    expect(validateInstitution("")).toBeNull();
    expect(validateInstitution("   ")).toBeNull();
  });
  it("rejects institutions over 80 chars", () => {
    expect(validateInstitution("x".repeat(81))?.field).toBe("institution");
  });
  it("accepts a valid institution", () => {
    expect(validateInstitution("Vanguard")).toBeNull();
  });
});

describe("validateBalance", () => {
  it("rejects non-numbers", () => {
    expect(validateBalance("100")?.field).toBe("balance");
    expect(validateBalance(null)?.field).toBe("balance");
    expect(validateBalance(undefined)?.field).toBe("balance");
    expect(validateBalance(NaN)?.field).toBe("balance");
    expect(validateBalance(Infinity)?.field).toBe("balance");
  });
  // An overdrawn checking account and a card carrying a statement credit are
  // both real states. Rejecting them forced the value to be clamped somewhere
  // downstream, and a clamp on the asset side overstates net worth.
  it("accepts a negative balance", () => {
    expect(validateBalance(-1)).toBeNull();
    expect(validateBalance(-500.25)).toBeNull();
  });
  it("rejects balances beyond the Decimal(14,2) headroom in either direction", () => {
    expect(validateBalance(1e12 + 1)?.field).toBe("balance");
    expect(validateBalance(-(1e12 + 1))?.field).toBe("balance");
  });
  it("accepts zero and valid positive balances", () => {
    expect(validateBalance(0)).toBeNull();
    expect(validateBalance(123456.78)).toBeNull();
  });
});

describe("validateAccountType", () => {
  it("accepts a known type", () => {
    expect(validateAccountType("brokerage")).toBeNull();
    expect(validateAccountType("401k")).toBeNull();
  });
  it("rejects unknown types", () => {
    expect(validateAccountType("savings")?.field).toBe("type");
    expect(validateAccountType(123)?.field).toBe("type");
    expect(validateAccountType(undefined)?.field).toBe("type");
  });
});

describe("parseCreateAccountBody", () => {
  it("rejects a non-object body", () => {
    const r = parseCreateAccountBody(null);
    expect(r.ok).toBe(false);
  });

  it("collects field errors for bad input", () => {
    const r = parseCreateAccountBody({ name: "", type: "nope", balance: "lots" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fieldErrors.name).toBeTruthy();
      expect(r.fieldErrors.type).toBeTruthy();
      expect(r.fieldErrors.balance).toBeTruthy();
    }
  });

  it("normalizes a valid body (trims name, null institution when absent)", () => {
    const r = parseCreateAccountBody({ name: "  Brokerage  ", type: "brokerage", balance: 10000 });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toEqual({
        name: "Brokerage",
        type: "brokerage",
        institution: null,
        balance: 10000,
      });
    }
  });

  it("trims a provided institution and nulls an empty one", () => {
    const withInst = parseCreateAccountBody({ name: "B", type: "brokerage", balance: 1, institution: "  Vanguard " });
    expect(withInst.ok && withInst.value.institution).toBe("Vanguard");
    const emptyInst = parseCreateAccountBody({ name: "B", type: "brokerage", balance: 1, institution: "  " });
    expect(emptyInst.ok && emptyInst.value.institution).toBeNull();
  });
});

describe("parseUpdateAccountBody", () => {
  it("rejects a non-object body", () => {
    expect(parseUpdateAccountBody(null).ok).toBe(false);
  });

  it("rejects an empty patch", () => {
    const r = parseUpdateAccountBody({});
    expect(r.ok).toBe(false);
  });

  it("accepts a balance-only patch", () => {
    const r = parseUpdateAccountBody({ balance: 5000 });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ balance: 5000 });
  });

  it("accepts a type-only patch (type is editable)", () => {
    const r = parseUpdateAccountBody({ type: "credit_card" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ type: "credit_card" });
  });

  it("collects field errors for invalid fields", () => {
    const r = parseUpdateAccountBody({ balance: NaN, type: "bogus" });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fieldErrors.balance).toBeTruthy();
      expect(r.fieldErrors.type).toBeTruthy();
    }
  });

  it("allows explicitly clearing the institution to null", () => {
    const r = parseUpdateAccountBody({ institution: null });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ institution: null });
  });

  it("accepts archivedAt: null (Restore) as the sole patch field", () => {
    const r = parseUpdateAccountBody({ archivedAt: null });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ archivedAt: null });
  });

  it("rejects any non-null archivedAt value — PATCH can only clear it, never set it", () => {
    const timestamp = parseUpdateAccountBody({ archivedAt: "2026-01-01T00:00:00.000Z" });
    expect(timestamp.ok).toBe(false);
    if (!timestamp.ok) expect(timestamp.fieldErrors.archivedAt).toBeTruthy();

    const truthy = parseUpdateAccountBody({ archivedAt: true });
    expect(truthy.ok).toBe(false);
    if (!truthy.ok) expect(truthy.fieldErrors.archivedAt).toBeTruthy();
  });

  it("allows archivedAt: null combined with another field in the same patch", () => {
    const r = parseUpdateAccountBody({ archivedAt: null, name: "Restored Account" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ archivedAt: null, name: "Restored Account" });
  });

  it.each([true, false])("accepts hiddenFromNetWorth: %s as the sole patch field", (hidden) => {
    const r = parseUpdateAccountBody({ hiddenFromNetWorth: hidden });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ hiddenFromNetWorth: hidden });
  });

  // A string "false" is truthy; coercing it would hide the account the caller
  // asked to show.
  it.each(["false", 1, null])("rejects a non-boolean hiddenFromNetWorth (%s)", (value) => {
    const r = parseUpdateAccountBody({ hiddenFromNetWorth: value });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.hiddenFromNetWorth).toBeTruthy();
  });
});

describe("Decimal(14,2) boundary", () => {
  // Balances are signed in both directions (an overdrawn asset, a credited
  // debt), so the magnitude limit has to hold on both ends.
  it("rejects exactly 1e12", () => {
    expect(validateBalance(1e12)).toEqual({
      field: "balance",
      message: "That amount is too large.",
    });
  });

  it("rejects exactly -1e12", () => {
    expect(validateBalance(-1e12)).toEqual({
      field: "balance",
      message: "That amount is too large.",
    });
  });

  it("accepts the largest storable magnitude in both directions", () => {
    expect(validateBalance(999_999_999_999.99)).toBeNull();
    expect(validateBalance(-999_999_999_999.99)).toBeNull();
  });

  it("rejects a magnitude that would round up to 10^12", () => {
    expect(validateBalance(999_999_999_999.995)).not.toBeNull();
    expect(validateBalance(-999_999_999_999.995)).not.toBeNull();
  });
});

describe("parseReorderAccountsBody", () => {
  it("accepts an ordered list of account ids", () => {
    const r = parseReorderAccountsBody({ accountIds: ["b", "a", "c"] });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toEqual({ accountIds: ["b", "a", "c"] });
  });

  it.each([
    ["a missing list", {}],
    ["an empty list", { accountIds: [] }],
    ["a non-string id", { accountIds: ["a", 7] }],
    ["an empty id", { accountIds: ["a", ""] }],
    // A repeated id has no single position to save.
    ["a repeated id", { accountIds: ["a", "b", "a"] }],
    ["more ids than any user has accounts", { accountIds: Array.from({ length: 501 }, (_, i) => `acc-${i}`) }],
  ])("rejects %s", (_label, body) => {
    const r = parseReorderAccountsBody(body);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.accountIds).toBeTruthy();
  });

  it("rejects a non-object body", () => {
    expect(parseReorderAccountsBody(null).ok).toBe(false);
  });
});

describe("validateAppreciationRatePct", () => {
  it("accepts ordinary and negative rates", () => {
    expect(validateAppreciationRatePct(3)).toBeNull();
    expect(validateAppreciationRatePct(-1.5)).toBeNull();
    expect(validateAppreciationRatePct(0)).toBeNull();
  });

  it("accepts both ends of the range", () => {
    expect(validateAppreciationRatePct(-10)).toBeNull();
    expect(validateAppreciationRatePct(20)).toBeNull();
  });

  // An annual rate outside -10..20 is a typo, not a forecast.
  it("rejects a rate outside -10 to 20", () => {
    expect(validateAppreciationRatePct(25)?.field).toBe("appreciationRatePct");
    expect(validateAppreciationRatePct(20.01)?.field).toBe("appreciationRatePct");
    expect(validateAppreciationRatePct(-10.01)?.field).toBe("appreciationRatePct");
  });

  it("rejects a non-number", () => {
    expect(validateAppreciationRatePct("3")?.field).toBe("appreciationRatePct");
    expect(validateAppreciationRatePct(NaN)?.field).toBe("appreciationRatePct");
    expect(validateAppreciationRatePct(Infinity)?.field).toBe("appreciationRatePct");
    expect(validateAppreciationRatePct(undefined)?.field).toBe("appreciationRatePct");
  });
});

describe("appreciation rate in the account body parsers", () => {
  it("create keeps a rate on a property and rounds it to hundredths", () => {
    const r = parseCreateAccountBody({
      name: "Rental duplex",
      type: "property",
      balance: 300000,
      appreciationRatePct: 3.255,
    });
    expect(r.ok && r.value.appreciationRatePct).toBe(3.26);
  });

  it("create treats an absent or null rate as not set", () => {
    const absent = parseCreateAccountBody({ name: "Rental duplex", type: "property", balance: 1 });
    expect(absent.ok && absent.value.appreciationRatePct).toBeUndefined();
    const explicit = parseCreateAccountBody({
      name: "Rental duplex",
      type: "property",
      balance: 1,
      appreciationRatePct: null,
    });
    expect(explicit.ok && explicit.value.appreciationRatePct).toBeNull();
  });

  it("create rejects a rate on any account that is not a property", () => {
    const r = parseCreateAccountBody({
      name: "Brokerage",
      type: "brokerage",
      balance: 1,
      appreciationRatePct: 4,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.appreciationRatePct).toBeTruthy();
  });

  it("create rejects an out-of-range or non-numeric rate", () => {
    for (const bad of [25, "3"]) {
      const r = parseCreateAccountBody({
        name: "Rental duplex",
        type: "property",
        balance: 1,
        appreciationRatePct: bad,
      });
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.fieldErrors.appreciationRatePct).toBeTruthy();
    }
  });

  // The parser can't see the stored type, so a rate-only patch passes here and
  // updateAccount checks it against the row (see id.test.ts).
  it("update accepts a rate-only patch", () => {
    const r = parseUpdateAccountBody({ appreciationRatePct: 4 });
    expect(r.ok && r.value).toEqual({ appreciationRatePct: 4 });
  });

  it("update accepts a rate alongside a property type", () => {
    const r = parseUpdateAccountBody({ type: "property", appreciationRatePct: -1.5 });
    expect(r.ok && r.value).toEqual({ type: "property", appreciationRatePct: -1.5 });
  });

  it("update rejects a rate alongside a non-property type", () => {
    const r = parseUpdateAccountBody({ type: "brokerage", appreciationRatePct: 4 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.appreciationRatePct).toBeTruthy();
  });

  it("update lets a rate be cleared with null, even on a non-property type", () => {
    const r = parseUpdateAccountBody({ type: "brokerage", appreciationRatePct: null });
    expect(r.ok && r.value).toEqual({ type: "brokerage", appreciationRatePct: null });
  });

  it("update rejects an out-of-range rate", () => {
    const r = parseUpdateAccountBody({ appreciationRatePct: 25 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fieldErrors.appreciationRatePct).toBeTruthy();
  });
});
