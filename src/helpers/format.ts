/**
 * Pure formatting helpers for display. Dates go through dayjs; money through
 * Intl.NumberFormat. Both are defensive: invalid/empty input renders as "—"
 * rather than throwing or showing "Invalid Date".
 */
import dayjs from "dayjs";

const EMPTY = "—";

/**
 * Cache one `Intl.NumberFormat` per currency. Constructing a formatter is far more
 * expensive than calling `.format()`, and the invoice table formats every row —
 * on both the desktop and mobile layouts — so at the 100-row page cap this saves
 * hundreds of allocations per render.
 */
const currencyFormatters = new Map<string, Intl.NumberFormat>();

function getCurrencyFormatter(code: string): Intl.NumberFormat {
  let formatter = currencyFormatters.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-GB", { style: "currency", currency: code });
    currencyFormatters.set(code, formatter);
  }
  return formatter;
}

/** Formats an ISO date as e.g. "27 May 2021"; "—" for empty/invalid. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return EMPTY;
  const date = dayjs(iso);
  return date.isValid() ? date.format("DD MMM YYYY") : EMPTY;
}

/** Formats an amount in the given ISO currency; falls back gracefully. */
export function formatMoney(amount: number, currency: string): string {
  if (!Number.isFinite(amount)) return EMPTY;
  const code = currency?.trim().toUpperCase();
  if (!code) return String(amount);
  try {
    return getCurrencyFormatter(code).format(amount);
  } catch {
    // Unknown/invalid currency code → show the number with the raw code.
    return `${amount.toLocaleString("en-GB")} ${code}`;
  }
}

export interface MoneyDisplay {
  /** ISO currency code shown as a stable-width visual prefix (USD, GBP, …). */
  currencyCode: string;
  /** Locale-formatted number without a currency symbol/code. */
  numericValue: string;
  /** Complete text exposed to assistive technology. */
  accessibleText: string;
}

/**
 * Splits money into a consistent currency-code + numeric presentation. This is
 * easier to scan in a mixed-currency table than variable-width symbols (`£`,
 * `US$`, `€`) while retaining an explicit, unambiguous screen-reader label.
 */
export function formatMoneyDisplay(amount: number, currency: string): MoneyDisplay {
  if (!Number.isFinite(amount)) {
    return { currencyCode: "", numericValue: EMPTY, accessibleText: EMPTY };
  }

  const currencyCode = currency?.trim().toUpperCase();
  if (!currencyCode) {
    const numericValue = amount.toLocaleString("en-GB");
    return { currencyCode: "", numericValue, accessibleText: numericValue };
  }

  try {
    const numericValue = getCurrencyFormatter(currencyCode)
      .formatToParts(amount)
      .filter((part) => part.type !== "currency")
      .map((part) => part.value)
      .join("")
      .trim();
    return {
      currencyCode,
      numericValue,
      accessibleText: `${currencyCode} ${numericValue}`,
    };
  } catch {
    const numericValue = amount.toLocaleString("en-GB");
    return {
      currencyCode,
      numericValue,
      accessibleText: `${currencyCode} ${numericValue}`,
    };
  }
}
