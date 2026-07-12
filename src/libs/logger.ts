/**
 * Central logger. All application logging goes through here so that:
 *  - sensitive values (tokens, passwords, secrets) are redacted before output,
 *  - log shape stays consistent and machine-parsable,
 *  - audit events (login, invoice creation) are clearly tagged.
 *
 * NEVER log request/response bodies of auth endpoints or raw Authorization /
 * org-token headers.
 */

type LogLevel = "debug" | "info" | "warn" | "error";

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|credential|email|phone|mobile/i;

/**
 * Sensitive substrings redacted wherever they appear (message or value):
 *  - JWT/JWE with 3–5 dot-separated segments (a full JWE is redacted whole);
 *  - `Bearer <token>`;
 *  - email addresses and E.164-style phone numbers (PII — checklist §6).
 *
 * NOTE: opaque tokens with no recognisable shape (e.g. a bare `org_token`) are
 * only redacted when they appear under a sensitive KEY in a context object, not
 * when interpolated raw into a free-text string — do not do that.
 */
const SENSITIVE_VALUE_PATTERN =
  /\beyJ[\w-]+(?:\.[\w-]+){2,4}\b|Bearer\s+\S+|[\w.+-]+@[\w-]+\.[\w.-]+|\+\d{7,15}\b/g;

/** Redacts sensitive substrings inside any free-text string (message or value). */
function redactString(text: string): string {
  return text.replace(SENSITIVE_VALUE_PATTERN, "[REDACTED]");
}

function redactValue(value: unknown): unknown {
  if (typeof value === "string") {
    return redactString(value);
  }
  if (Array.isArray(value)) {
    return value.map(redactValue);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, val]) =>
        SENSITIVE_KEY_PATTERN.test(key) ? [key, "[REDACTED]"] : [key, redactValue(val)],
      ),
    );
  }
  return value;
}

function emit(level: LogLevel, message: string, context?: object): void {
  const entry = {
    level,
    // The message is free text and may accidentally interpolate a token, so it
    // is redacted just like context values.
    message: redactString(message),
    timestamp: new Date().toISOString(),
    ...(context ? { context: redactValue(context) } : {}),
  };
  console[level === "debug" ? "log" : level](JSON.stringify(entry));
}

export const logger = {
  debug: (message: string, context?: object) => {
    if (process.env.NODE_ENV !== "production") emit("debug", message, context);
  },
  info: (message: string, context?: object) => emit("info", message, context),
  warn: (message: string, context?: object) => emit("warn", message, context),
  error: (message: string, context?: object) => emit("error", message, context),
  /** Security-relevant events: login success/failure, invoice created, rate-limit hit. */
  audit: (event: string, context?: object) => emit("info", `[AUDIT] ${event}`, context),
};
