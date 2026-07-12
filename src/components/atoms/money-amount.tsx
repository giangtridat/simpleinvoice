import { formatMoneyDisplay } from "@/helpers/format";

interface MoneyAmountProps {
  amount: number;
  currency: string;
  align?: "start" | "end";
  size?: "sm" | "md";
}

/**
 * Mixed-currency amount optimized for scanning in tables and cards. The visual
 * currency code and decimal fraction are separated, while screen readers receive
 * one complete unambiguous value such as "USD 10,000.00".
 */
export function MoneyAmount({ amount, currency, align = "end", size = "sm" }: MoneyAmountProps) {
  const display = formatMoneyDisplay(amount, currency);
  const decimalAt = display.numericValue.lastIndexOf(".");
  const hasFraction = decimalAt > -1;
  const whole = hasFraction ? display.numericValue.slice(0, decimalAt) : display.numericValue;
  const fraction = hasFraction ? display.numericValue.slice(decimalAt) : "";

  return (
    <span
      className={`inline-flex items-baseline gap-2 ${align === "end" ? "justify-end" : "justify-start"}`}
    >
      <span className="sr-only">{display.accessibleText}</span>
      {display.currencyCode ? (
        <span
          aria-hidden
          className="min-w-8 rounded-md bg-zinc-100 px-1.5 py-0.5 text-center text-[10px] font-bold tracking-wide text-zinc-600"
        >
          {display.currencyCode}
        </span>
      ) : null}
      <span
        aria-hidden
        className={`${size === "md" ? "text-base" : "text-sm"} font-semibold whitespace-nowrap text-zinc-950 tabular-nums`}
      >
        {whole}
        <span className="text-[0.8em] font-medium text-zinc-500">{fraction}</span>
      </span>
    </span>
  );
}
