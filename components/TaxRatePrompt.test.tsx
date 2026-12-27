import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import TaxRatePrompt from "./TaxRatePrompt";

const LABEL = "Effective tax rate (%)";

function setup() {
  const onSet = vi.fn();
  render(<TaxRatePrompt inputId="test-tax-prompt" intro="Savings need a tax rate to start from." onSet={onSet} />);
  const type = (value: string) => fireEvent.change(screen.getByLabelText(LABEL), { target: { value } });
  // fireEvent.submit rather than a click: happy-dom does not always turn a
  // button click into a form submit (see CLAUDE.md).
  const submit = () => {
    const form = screen.getByLabelText(LABEL).closest("form");
    if (!form) throw new Error("The tax prompt is not a form");
    fireEvent.submit(form);
  };
  return { onSet, type, submit };
}

describe("TaxRatePrompt", () => {
  it("shows the caller's intro and the standing explanation", () => {
    setup();
    expect(screen.getByText("Savings need a tax rate to start from.")).toBeInTheDocument();
    expect(screen.getByText("We couldn't estimate this from your transactions.")).toBeInTheDocument();
  });

  it("submits the typed rate", () => {
    const { onSet, type, submit } = setup();
    type("25");
    submit();
    expect(onSet).toHaveBeenCalledExactlyOnceWith(25);
  });

  it("waits for the submit, so a rate typed one digit at a time is not committed early", () => {
    const { onSet, type } = setup();
    type("2");
    type("25");
    expect(onSet).not.toHaveBeenCalled();
  });

  it.each(["", "-1", "60.5", "70"])("rejects %j and says why", (value) => {
    const { onSet, type, submit } = setup();
    type(value);
    expect(screen.queryByText("Enter a rate from 0 to 60.")).not.toBeInTheDocument();
    submit();
    expect(screen.getByText("Enter a rate from 0 to 60.")).toBeInTheDocument();
    expect(onSet).not.toHaveBeenCalled();
  });

  it("accepts the bounds", () => {
    const { onSet, type, submit } = setup();
    type("0");
    submit();
    type("60");
    submit();
    expect(onSet).toHaveBeenNthCalledWith(1, 0);
    expect(onSet).toHaveBeenNthCalledWith(2, 60);
  });

  it("clears the range message when the entry is edited again", () => {
    const { type, submit } = setup();
    type("70");
    submit();
    expect(screen.getByText("Enter a rate from 0 to 60.")).toBeInTheDocument();
    type("7");
    expect(screen.queryByText("Enter a rate from 0 to 60.")).not.toBeInTheDocument();
  });
});
