import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Input } from "./input";
import { Label } from "./label";
import { Select } from "./select";

describe("form control atoms", () => {
  it("connects the shared label and input while exposing invalid state", () => {
    render(
      <>
        <Label htmlFor="customer" required>
          Customer
        </Label>
        <Input id="customer" isInvalid />
      </>,
    );

    expect(screen.getByRole("textbox", { name: "Customer" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("renders native select options and forwards its accessible name", () => {
    render(
      <Select
        aria-label="Status"
        defaultValue="due"
        options={[
          { value: "", label: "All statuses" },
          { value: "due", label: "Due" },
        ]}
      />,
    );

    expect(screen.getByRole("combobox", { name: "Status" })).toHaveValue("due");
    expect(screen.getAllByRole("option")).toHaveLength(2);
  });
});
