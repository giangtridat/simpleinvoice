import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Button } from "./button";

describe("Button", () => {
  it("defaults to a non-submitting button type", () => {
    render(<Button>Open</Button>);

    expect(screen.getByRole("button", { name: "Open" })).toHaveAttribute("type", "button");
  });

  it("applies shared variant and size styles", () => {
    render(
      <Button variant="ghost" size="icon" aria-label="Close">
        ×
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Close" });
    expect(button).toHaveClass("bg-transparent", "size-11");
  });

  it("preserves an explicit submit type", () => {
    render(<Button type="submit">Save</Button>);

    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "submit");
  });

  it("exposes and disables the loading state", () => {
    render(
      <Button isLoading loadingText="Saving…">
        Save
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Saving…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });
});
