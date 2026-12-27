import { useState } from "react";
import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import IncomeStreamsEditor, { newIncomeDraft, type IncomeDraft } from "./IncomeStreamsEditor";
import type { PropertyAccountOption } from "@/lib/types";

function Harness({
  initial = [],
  errors = {},
  properties = [],
}: {
  initial?: IncomeDraft[];
  errors?: Record<string, string>;
  properties?: PropertyAccountOption[];
}) {
  const [rows, setRows] = useState(initial);
  return <IncomeStreamsEditor rows={rows} errors={errors} properties={properties} onChange={setRows} />;
}

const DUPLEX: PropertyAccountOption = { id: "p1", name: "Rental duplex", archived: false, eligible: true };

describe("IncomeStreamsEditor", () => {
  it("adds a salary row paid every two weeks", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "+ Add income" }));
    expect(screen.getByLabelText("Income 1 type")).toHaveValue("salary");
    expect(screen.getByLabelText("Income 1 frequency")).toHaveValue("biweekly");
  });

  it("moves an untouched default frequency along with the kind", async () => {
    render(<Harness initial={[newIncomeDraft()]} />);
    await userEvent.selectOptions(screen.getByLabelText("Income 1 type"), "bonus");
    expect(screen.getByLabelText("Income 1 frequency")).toHaveValue("annual");
  });

  it("keeps a frequency the user picked when the kind changes", async () => {
    render(<Harness initial={[newIncomeDraft()]} />);
    await userEvent.selectOptions(screen.getByLabelText("Income 1 frequency"), "semimonthly");
    await userEvent.selectOptions(screen.getByLabelText("Income 1 type"), "bonus");
    expect(screen.getByLabelText("Income 1 frequency")).toHaveValue("semimonthly");
  });

  it("removes a row", async () => {
    render(<Harness initial={[newIncomeDraft(), newIncomeDraft("rental")]} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove income 1" }));
    expect(screen.getByLabelText("Income 1 type")).toHaveValue("rental");
    expect(screen.queryByLabelText("Income 2 type")).not.toBeInTheDocument();
  });

  it("totals the rows whose amounts parse, commas allowed", async () => {
    render(<Harness initial={[newIncomeDraft(), newIncomeDraft("rsu"), newIncomeDraft("bonus")]} />);
    await userEvent.type(screen.getByLabelText("Income 1 annual amount"), "90,000");
    await userEvent.type(screen.getByLabelText("Income 2 annual amount"), "20000.50");
    await userEvent.type(screen.getByLabelText("Income 3 annual amount"), "lots");
    expect(screen.getByTestId("income-total")).toHaveTextContent("$110,000.50");
  });

  it("shows $0.00 with no rows", () => {
    render(<Harness />);
    expect(screen.getByTestId("income-total")).toHaveTextContent("$0.00");
  });

  it("renders a row's field error under that row", () => {
    render(
      <Harness
        initial={[newIncomeDraft(), newIncomeDraft()]}
        errors={{ "incomeStreams.1.annualAmount": "Enter an amount above $0." }}
      />,
    );
    expect(screen.getByText("Enter an amount above $0.")).toBeInTheDocument();
    expect(screen.getByLabelText("Income 2 annual amount")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Income 1 annual amount")).not.toHaveAttribute("aria-invalid");
  });

  describe("property link", () => {
    it("shows the Property select only on rental streams", async () => {
      render(<Harness initial={[newIncomeDraft(), newIncomeDraft("rental")]} properties={[DUPLEX]} />);
      expect(screen.queryByLabelText("Income 1 property")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Income 2 property")).toBeInTheDocument();

      await userEvent.selectOptions(screen.getByLabelText("Income 1 type"), "rental");
      expect(screen.getByLabelText("Income 1 property")).toBeInTheDocument();
    });

    it("defaults to None and offers the user's properties", () => {
      render(<Harness initial={[newIncomeDraft("rental")]} properties={[DUPLEX]} />);
      const select = screen.getByLabelText("Income 1 property");
      expect(select).toHaveValue("");
      expect(screen.getByRole("option", { name: "None (counts indefinitely)" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "Rental duplex" })).toBeInTheDocument();
    });

    it("links a property when chosen and clears it when the kind stops being rental", async () => {
      render(<Harness initial={[newIncomeDraft("rental")]} properties={[DUPLEX]} />);
      await userEvent.selectOptions(screen.getByLabelText("Income 1 property"), "p1");
      expect(screen.getByLabelText("Income 1 property")).toHaveValue("p1");

      await userEvent.selectOptions(screen.getByLabelText("Income 1 type"), "bonus");
      await userEvent.selectOptions(screen.getByLabelText("Income 1 type"), "rental");
      expect(screen.getByLabelText("Income 1 property")).toHaveValue("");
    });

    it("reads an archived property as removed", () => {
      const archived: PropertyAccountOption = { id: "p2", name: "Old condo", archived: true, eligible: true };
      const row = { ...newIncomeDraft("rental"), propertyAccountId: "p2" };
      render(<Harness initial={[row]} properties={[DUPLEX, archived]} />);
      expect(screen.getByLabelText("Income 1 property")).toHaveValue("p2");
      expect(screen.getByRole("option", { name: "Old condo (removed)" })).toBeInTheDocument();
    });

    it("only offers an archived property to the row that holds it", () => {
      const archived: PropertyAccountOption = { id: "p2", name: "Old condo", archived: true, eligible: true };
      const held = { ...newIncomeDraft("rental"), propertyAccountId: "p2" };
      render(<Harness initial={[held, newIncomeDraft("rental")]} properties={[archived]} />);
      expect(
        within(screen.getByLabelText("Income 1 property")).getByRole("option", { name: "Old condo (removed)" }),
      ).toBeInTheDocument();
      expect(within(screen.getByLabelText("Income 2 property")).queryByRole("option", { name: /Old condo/ })).toBeNull();
    });

    it("flags a rental link to an account that is no longer a property", () => {
      const retyped: PropertyAccountOption = { id: "p3", name: "Former house", archived: false, eligible: false };
      const row = { ...newIncomeDraft("rental"), propertyAccountId: "p3" };
      render(<Harness initial={[row, newIncomeDraft("rental")]} properties={[retyped]} />);
      expect(screen.getByRole("option", { name: "Former house (no longer a property)" })).toBeInTheDocument();
      expect(screen.getByLabelText("Income 1 property")).toHaveAttribute("data-state", "ineligible");
      // Never offered to a row that doesn't already hold it.
      expect(screen.getByLabelText("Income 2 property")).not.toHaveTextContent("Former house");
    });

    it("renders a row's property error under that row", () => {
      render(
        <Harness
          initial={[newIncomeDraft("rental")]}
          properties={[DUPLEX]}
          errors={{ "incomeStreams.0.propertyAccountId": "Choose one of your accounts." }}
        />,
      );
      expect(screen.getByText("Choose one of your accounts.")).toBeInTheDocument();
      expect(screen.getByLabelText("Income 1 property")).toHaveAttribute("aria-invalid", "true");
    });
  });
});
