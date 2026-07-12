import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SearchBox } from "./search-box";

afterEach(() => {
  vi.useRealTimers();
});

describe("SearchBox", () => {
  it("emits the trimmed value only after the debounce pause", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    render(<SearchBox label="Search" onSearch={onSearch} />);

    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "cat " } });
    expect(onSearch).not.toHaveBeenCalled(); // not until the pause
    act(() => vi.advanceTimersByTime(350));
    expect(onSearch).toHaveBeenCalledWith("cat");
  });

  it("resyncs the input to a real external change (Back/Forward)", () => {
    const { rerender } = render(<SearchBox label="Search" onSearch={vi.fn()} initialValue="cat" />);
    expect(screen.getByRole("searchbox")).toHaveValue("cat");
    // URL changed underneath us (e.g. Back) to a value this box did not emit.
    rerender(<SearchBox label="Search" onSearch={vi.fn()} initialValue="dog" />);
    expect(screen.getByRole("searchbox")).toHaveValue("dog");
  });

  it("does not clobber characters typed while our own emit is echoed back via the URL", () => {
    vi.useFakeTimers();
    const onSearch = vi.fn();
    const { rerender } = render(<SearchBox label="Search" onSearch={onSearch} initialValue="" />);
    const input = screen.getByRole("searchbox");

    fireEvent.change(input, { target: { value: "cat" } });
    act(() => vi.advanceTimersByTime(350));
    expect(onSearch).toHaveBeenCalledWith("cat");

    // User keeps typing BEFORE the parent echoes "cat" into initialValue (the
    // debounce for "cats" has not fired yet, so `debounced` is still "cat").
    fireEvent.change(input, { target: { value: "cats" } });

    // Now the echo arrives — it must NOT reset the box back to "cat".
    rerender(<SearchBox label="Search" onSearch={onSearch} initialValue="cat" />);
    expect(input).toHaveValue("cats");
  });
});
