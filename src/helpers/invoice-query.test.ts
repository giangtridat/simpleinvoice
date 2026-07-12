import { describe, expect, it } from "vitest";

import { parseInvoiceListQuery, toBrowserQuery, toUpstreamSearchParams } from "./invoice-query";

function parse(query: string) {
  return parseInvoiceListQuery(new URLSearchParams(query));
}

describe("parseInvoiceListQuery", () => {
  it("returns defaults for an empty query", () => {
    expect(parse("")).toEqual({
      pageNum: 1,
      pageSize: 10,
      sortBy: "INVOICE_DATE",
      ordering: "DESCENDING",
      status: undefined,
      keyword: undefined,
    });
  });

  it("accepts valid values", () => {
    const params = parse(
      "pageNum=3&pageSize=25&sortBy=DUE_DATE&ordering=ASCENDING&status=Paid&keyword=INV1",
    );
    expect(params).toMatchObject({
      pageNum: 3,
      pageSize: 25,
      sortBy: "DUE_DATE",
      ordering: "ASCENDING",
      status: "Paid",
      keyword: "INV1",
    });
  });

  it("clamps pageSize to [1, 100] and pageNum to >= 1", () => {
    expect(parse("pageSize=9999").pageSize).toBe(100);
    expect(parse("pageSize=0").pageSize).toBe(1);
    expect(parse("pageNum=-5").pageNum).toBe(1);
    expect(parse("pageNum=abc").pageNum).toBe(1); // non-numeric → default
  });

  it("falls back to defaults for non-whitelisted sortBy/ordering/status", () => {
    const params = parse("sortBy=DROP_TABLE&ordering=SIDEWAYS&status=Hacked");
    expect(params.sortBy).toBe("INVOICE_DATE");
    expect(params.ordering).toBe("DESCENDING");
    expect(params.status).toBeUndefined();
  });

  it("trims and truncates the keyword", () => {
    expect(parse("keyword=%20%20hello%20%20").keyword).toBe("hello");
    expect(parse(`keyword=${"x".repeat(200)}`).keyword).toHaveLength(100);
  });

  it("accepts a valid YYYY-MM-DD date range and drops bad/inverted ones", () => {
    const ok = parse("fromDate=2026-06-01&toDate=2026-06-30");
    expect(ok.fromDate).toBe("2026-06-01");
    expect(ok.toDate).toBe("2026-06-30");
    // Bad format / impossible date → dropped.
    expect(parse("fromDate=2026-13-40").fromDate).toBeUndefined();
    expect(parse("fromDate=nope").fromDate).toBeUndefined();
    // Inverted range (from > to) → BOTH dropped (avoids a confusing empty list).
    const inverted = parse("fromDate=2026-06-30&toDate=2026-06-01");
    expect(inverted.fromDate).toBeUndefined();
    expect(inverted.toDate).toBeUndefined();
  });
});

describe("toUpstreamSearchParams", () => {
  it("includes required params and omits absent optional ones", () => {
    const search = toUpstreamSearchParams(parse(""));
    expect(search.get("pageNum")).toBe("1");
    expect(search.get("sortBy")).toBe("INVOICE_DATE");
    expect(search.get("status")).toBeNull();
    expect(search.get("keyword")).toBeNull();
    expect(search.get("fromDate")).toBeNull();
  });

  it("serializes the date range to the upstream query", () => {
    const search = toUpstreamSearchParams(parse("fromDate=2026-06-01&toDate=2026-06-30"));
    expect(search.get("fromDate")).toBe("2026-06-01");
    expect(search.get("toDate")).toBe("2026-06-30");
  });

  it("URL-encodes a keyword safely (no injection into the query)", () => {
    const search = toUpstreamSearchParams(parse("keyword=a%26b%3Dc"));
    expect(search.toString()).toContain("keyword=a%26b%3Dc");
  });
});

describe("toBrowserQuery", () => {
  it("omits values equal to the defaults", () => {
    expect(toBrowserQuery(parse(""))).toEqual({});
    expect(toBrowserQuery(parse("pageNum=2&status=Paid"))).toEqual({
      pageNum: "2",
      status: "Paid",
    });
  });
});
