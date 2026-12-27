import { describe, it, expect, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithApp } from "./__tests__/test-utils";
import Sidebar from "./Sidebar";

vi.mock("next/navigation", () => ({
  usePathname: () => "/net-worth",
}));

// The nav's children in DOM order, with each separator shown as "---", so one
// assertion pins both the item order and where the divider falls.
function navOutline(): string[] {
  const nav = screen.getByRole("navigation");
  return Array.from(nav.children).map(el =>
    el.getAttribute("role") === "separator" ? "---" : (el.textContent ?? "").trim(),
  );
}

describe("Sidebar", () => {
  it("lists Net Worth first and divides the money pages, the planning pages and the settings pages", () => {
    renderWithApp(<Sidebar />);
    expect(navOutline()).toEqual([
      "Net Worth",
      "Monthly Review",
      "Transactions",
      "---",
      "Projections",
      "FIRE",
      "---",
      "Financial Profile",
      "Profile",
    ]);
  });

  it("links Projections to its page, in the same section as FIRE", () => {
    renderWithApp(<Sidebar />);
    expect(
      within(screen.getByRole("navigation")).getByRole("link", { name: /Projections/ }),
    ).toHaveAttribute("href", "/projections");
    const outline = navOutline();
    expect(outline.indexOf("FIRE") - outline.indexOf("Projections")).toBe(1);
  });

  it("links FIRE to the FIRE calculator", () => {
    renderWithApp(<Sidebar />);
    expect(within(screen.getByRole("navigation")).getByRole("link", { name: /FIRE/ })).toHaveAttribute(
      "href",
      "/fire",
    );
  });

  it("links Monthly Review to its own route, now that / lands on Net Worth", () => {
    renderWithApp(<Sidebar />);
    const nav = screen.getByRole("navigation");
    expect(within(nav).getByRole("link", { name: /Monthly Review/ })).toHaveAttribute(
      "href",
      "/monthly-review",
    );
    expect(within(nav).getByRole("link", { name: /Net Worth/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
