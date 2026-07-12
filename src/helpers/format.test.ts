import { describe, expect, it } from "vitest";

import { formatDate, formatMoney } from "./format";

describe("formatDate", () => {
  it("formats a valid ISO date", () => {
    expect(formatDate("2021-05-27")).toBe("27 May 2021");
  });

  it("returns a dash for empty/invalid input", () => {
    expect(formatDate("")).toBe("—");
    expect(formatDate(null)).toBe("—");
    expect(formatDate("not-a-date")).toBe("—");
  });
});

describe("formatMoney", () => {
  it("formats an amount in the given currency", () => {
    expect(formatMoney(1000, "GBP")).toBe("£1,000.00");
  });

  it("uses the code for a non-standard 3-letter currency", () => {
    expect(formatMoney(1000, "ZZZ")).toContain("ZZZ");
  });

  it("does not throw on a malformed currency code", () => {
    expect(formatMoney(1000, "!!")).toContain("1,000");
  });

  it("returns a dash for a non-finite amount", () => {
    expect(formatMoney(Number.NaN, "GBP")).toBe("—");
  });
});
