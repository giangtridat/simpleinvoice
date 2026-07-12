import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { getPaginationItems, Pagination } from "./pagination";

describe("getPaginationItems", () => {
  it("lists every page when there are few", () => {
    expect(getPaginationItems(1, 3)).toEqual([1, 2, 3]);
  });

  it("windows around the current page with ellipses for big data", () => {
    // 999 pages, on page 500 → first, gap, 499-501, gap, last. Fixed width.
    expect(getPaginationItems(500, 999)).toEqual([1, "ellipsis", 499, 500, 501, "ellipsis", 999]);
  });

  it("drops the leading ellipsis near the start", () => {
    expect(getPaginationItems(2, 999)).toEqual([1, 2, 3, "ellipsis", 999]);
  });

  it("drops the trailing ellipsis near the end", () => {
    expect(getPaginationItems(998, 999)).toEqual([1, "ellipsis", 997, 998, 999]);
  });

  it("shows the single hidden page instead of a one-page ellipsis (start)", () => {
    expect(getPaginationItems(4, 999)).toEqual([1, 2, 3, 4, 5, "ellipsis", 999]);
  });

  it("shows the single hidden page instead of a one-page ellipsis (end)", () => {
    expect(getPaginationItems(996, 999)).toEqual([1, "ellipsis", 995, 996, 997, 998, 999]);
  });

  it("handles a single page", () => {
    expect(getPaginationItems(1, 1)).toEqual([1]);
  });
});

describe("Pagination", () => {
  it("jumps to the last page via the » control (big-data navigation)", async () => {
    const onPageChange = vi.fn();
    // 10000 invoices, pageSize 10 → 1000 pages.
    render(<Pagination pageNum={1} pageSize={10} total={10000} onPageChange={onPageChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Last page" }));
    expect(onPageChange).toHaveBeenCalledWith(1000);
  });

  it("jumps directly to a numbered page", async () => {
    const onPageChange = vi.fn();
    render(<Pagination pageNum={1} pageSize={10} total={30} onPageChange={onPageChange} />);
    await userEvent.click(screen.getByRole("button", { name: "Page 3" }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });

  it("jumps to a typed page via the Go-to-page input (clamped to range)", () => {
    const onPageChange = vi.fn();
    render(<Pagination pageNum={1} pageSize={10} total={271} onPageChange={onPageChange} />);
    const input = screen.getByLabelText("Go to page");
    const form = input.closest("form")!;

    fireEvent.change(input, { target: { value: "5" } });
    fireEvent.submit(form);
    expect(onPageChange).toHaveBeenLastCalledWith(5);

    // Above the max (28 pages) → clamped.
    fireEvent.change(input, { target: { value: "999" } });
    fireEvent.submit(form);
    expect(onPageChange).toHaveBeenLastCalledWith(28);
  });

  it("hides the Go-to-page input when there is only one page", () => {
    render(<Pagination pageNum={1} pageSize={10} total={5} onPageChange={vi.fn()} />);
    expect(screen.queryByLabelText("Go to page")).not.toBeInTheDocument();
  });

  it("disables first/prev on page 1 and marks the current page", () => {
    render(<Pagination pageNum={1} pageSize={10} total={30} onPageChange={vi.fn()} />);
    expect(screen.getByRole("button", { name: "First page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Page 1" })).toHaveAttribute("aria-current", "page");
  });
});
