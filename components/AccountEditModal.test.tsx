import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AccountEditModal from "./AccountEditModal";
import type { Account } from "@/lib/types";

function account(overrides: Partial<Account> = {}): Account {
  return {
    id: "acc-1",
    name: "Fidelity Brokerage",
    type: "brokerage",
    institution: "Fidelity",
    balance: 10000,
    balanceAsOf: "2026-07-17T00:00:00.000Z",
    hiddenFromNetWorth: false,
    appreciationRatePct: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-17T00:00:00.000Z",
    ...overrides,
  };
}

describe("AccountEditModal — add mode", () => {
  it("shows 'Add Account' title and an empty form", () => {
    render(<AccountEditModal onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByRole("heading", { name: "Add Account" })).toBeInTheDocument();
    expect(screen.getByLabelText("Account name")).toHaveValue("");
  });

  it("groups the type select into optgroups by bucket", () => {
    render(<AccountEditModal onSave={vi.fn()} onClose={vi.fn()} />);
    const select = screen.getByLabelText("Type") as HTMLSelectElement;
    const groupLabels = Array.from(select.querySelectorAll("optgroup")).map((g) => g.label);
    expect(groupLabels).toEqual(["Cash", "Investments", "Retirement", "Real Estate", "Debt"]);
  });

  // 'uncategorized' contributes to no net-worth total, so it is a state the
  // import assigns and the user moves out of — never one they opt into.
  it("does not offer Uncategorized when adding an account", () => {
    render(<AccountEditModal onSave={vi.fn()} onClose={vi.fn()} />);
    const select = screen.getByLabelText("Type") as HTMLSelectElement;
    const values = Array.from(select.querySelectorAll("option")).map((o) => o.value);
    expect(values).not.toContain("uncategorized");
  });

  it("rejects an empty name", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal onSave={onSave} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Balance"), "100");
    await userEvent.click(screen.getByRole("button", { name: "Add Account" }));
    expect(screen.getByText(/Account name is required/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("rejects a missing balance", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal onSave={onSave} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Account name"), "New Account");
    await userEvent.click(screen.getByRole("button", { name: "Add Account" }));
    expect(screen.getByText(/Enter a valid amount/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("calls onSave with the normalized payload on valid input", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal onSave={onSave} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Account name"), "  My Brokerage  ");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "brokerage");
    await userEvent.type(screen.getByLabelText(/Institution/), "  Vanguard  ");
    await userEvent.type(screen.getByLabelText("Balance"), "5000");
    await userEvent.click(screen.getByRole("button", { name: "Add Account" }));

    expect(onSave).toHaveBeenCalledWith({
      name: "My Brokerage",
      type: "brokerage",
      institution: "Vanguard",
      balance: 5000,
    });
  });

  it("normalizes a blank institution to null", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal onSave={onSave} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Account name"), "Cash");
    await userEvent.type(screen.getByLabelText("Balance"), "100");
    await userEvent.click(screen.getByRole("button", { name: "Add Account" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ institution: null }));
  });

  // An overdrawn asset and a card carrying a statement credit are both real
  // states the balance import can produce, so the editor has to accept them
  // too — otherwise a user can see a value it refuses to let them re-enter.
  it("accepts a negative balance", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal onSave={onSave} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Account name"), "Overdrawn Checking");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "cash");
    await userEvent.type(screen.getByLabelText("Balance"), "-50");
    await userEvent.click(screen.getByRole("button", { name: "Add Account" }));

    expect(screen.queryByText(/Enter a valid amount/)).not.toBeInTheDocument();
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Overdrawn Checking", balance: -50 }),
    );
  });
});

describe("AccountEditModal — edit mode", () => {
  it("prefills all fields, including type, from the existing account", () => {
    render(<AccountEditModal account={account()} onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.getByText("Edit Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Account name")).toHaveValue("Fidelity Brokerage");
    expect(screen.getByLabelText("Type")).toHaveValue("brokerage");
    expect(screen.getByLabelText(/Institution/)).toHaveValue("Fidelity");
    expect(screen.getByLabelText("Balance")).toHaveValue(10000);
  });

  // An import-assigned uncategorized account has to be able to show its own
  // current value, and be correctable — the whole point of surfacing it.
  it("shows Uncategorized when editing an account that already has it, and lets the user move off it", async () => {
    const onSave = vi.fn();
    render(
      <AccountEditModal
        account={{ ...account(), type: "uncategorized" }}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByLabelText("Type")).toHaveValue("uncategorized");

    await userEvent.selectOptions(screen.getByLabelText("Type"), "credit_card");
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ type: "credit_card" }));
  });

  it("allows changing the type in edit mode", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal account={account()} onSave={onSave} onClose={vi.fn()} />);
    await userEvent.selectOptions(screen.getByLabelText("Type"), "credit_card");
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ type: "credit_card" }));
  });
});

describe("AccountEditModal — dismissal", () => {
  it("calls onClose when the backdrop is clicked", async () => {
    const onClose = vi.fn();
    render(<AccountEditModal onSave={vi.fn()} onClose={onClose} />);
    await userEvent.click(screen.getByLabelText("Close modal"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("calls onClose on Escape", async () => {
    const onClose = vi.fn();
    render(<AccountEditModal onSave={vi.fn()} onClose={onClose} />);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe("AccountEditModal — appreciation rate", () => {
  const RATE_LABEL = "Appreciation rate (%/yr)";

  it("shows the field, with its hint, for a property", () => {
    render(
      <AccountEditModal
        account={account({ type: "property", name: "Rental duplex" })}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByLabelText(RATE_LABEL)).toBeInTheDocument();
    expect(
      screen.getByText("Nominal, before inflation. Leave blank to hold its value in today's dollars."),
    ).toBeInTheDocument();
  });

  it("does not show the field for a cash account", () => {
    render(
      <AccountEditModal account={account({ type: "cash" })} onSave={vi.fn()} onClose={vi.fn()} />,
    );
    expect(screen.queryByLabelText(RATE_LABEL)).not.toBeInTheDocument();
  });

  it("appears when the type is switched to property, and goes when switched away", async () => {
    render(<AccountEditModal onSave={vi.fn()} onClose={vi.fn()} />);
    expect(screen.queryByLabelText(RATE_LABEL)).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Type"), "property");
    expect(screen.getByLabelText(RATE_LABEL)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("Type"), "cash");
    expect(screen.queryByLabelText(RATE_LABEL)).not.toBeInTheDocument();
  });

  it("prefills the stored rate", () => {
    render(
      <AccountEditModal
        account={account({ type: "property", appreciationRatePct: 3 })}
        onSave={vi.fn()}
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByLabelText(RATE_LABEL)).toHaveValue(3);
  });

  it("submits the rate it was given", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal onSave={onSave} onClose={vi.fn()} />);
    await userEvent.type(screen.getByLabelText("Account name"), "Rental duplex");
    await userEvent.selectOptions(screen.getByLabelText("Type"), "property");
    await userEvent.type(screen.getByLabelText("Balance"), "300000");
    await userEvent.type(screen.getByLabelText(RATE_LABEL), "4");
    await userEvent.click(screen.getByRole("button", { name: "Add Account" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ type: "property", balance: 300000, appreciationRatePct: 4 }),
    );
  });

  it("submits null when the field is left blank, so an existing rate can be cleared", async () => {
    const onSave = vi.fn();
    render(
      <AccountEditModal
        account={account({ type: "property", appreciationRatePct: 3 })}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    );
    await userEvent.clear(screen.getByLabelText(RATE_LABEL));
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ appreciationRatePct: null }));
  });

  it("does not send a rate for an account that is not a property", async () => {
    const onSave = vi.fn();
    render(<AccountEditModal account={account()} onSave={onSave} onClose={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(onSave.mock.calls[0][0]).not.toHaveProperty("appreciationRatePct");
  });

  it("rejects a rate outside the range and does not save", async () => {
    const onSave = vi.fn();
    render(
      <AccountEditModal account={account({ type: "property" })} onSave={onSave} onClose={vi.fn()} />,
    );
    await userEvent.type(screen.getByLabelText(RATE_LABEL), "25");
    await userEvent.click(screen.getByRole("button", { name: "Save Changes" }));
    expect(screen.getByText(/between -10 and 20/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });
});
