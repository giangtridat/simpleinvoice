import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Breadcrumbs } from "./breadcrumbs";

describe("Breadcrumbs", () => {
  it("renders nothing for a single (or empty) trail — a lone crumb is noise", () => {
    const { container } = render(<Breadcrumbs items={[{ label: "Invoices" }]} />);
    expect(container).toBeEmptyDOMElement();
    const { container: empty } = render(<Breadcrumbs items={[]} />);
    expect(empty).toBeEmptyDOMElement();
  });

  it("links the ancestors and marks the last crumb as the current page", () => {
    render(
      <Breadcrumbs items={[{ label: "Invoices", href: "/invoices" }, { label: "My profile" }]} />,
    );
    expect(screen.getByRole("navigation", { name: /breadcrumb/i })).toBeInTheDocument();

    const link = screen.getByRole("link", { name: "Invoices" });
    expect(link).toHaveAttribute("href", "/invoices");

    const current = screen.getByText("My profile");
    expect(current).toHaveAttribute("aria-current", "page");
    // The current page is not a link.
    expect(screen.queryByRole("link", { name: "My profile" })).not.toBeInTheDocument();
  });
});
