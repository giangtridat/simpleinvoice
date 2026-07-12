/** Shared, named regular expressions used across application boundaries. */

/** Strict ISO calendar-date shape; semantic validity is checked separately. */
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Public static-asset extensions recognized by the route-protection proxy. */
export const STATIC_ASSET_PATTERN =
  /\.(?:svg|png|jpg|jpeg|webp|gif|ico|css|js|map|txt|woff2?|ttf|eot)$/i;

/** One or more trailing slashes, stripped before composing upstream URLs. */
export const TRAILING_SLASH_PATTERN = /\/+$/;

/** Context keys whose values must always be redacted from application logs. */
export const SENSITIVE_LOG_KEY_PATTERN =
  /password|secret|token|authorization|cookie|credential|email|phone|mobile/i;

/** Token and PII shapes redacted even when embedded in free-text log values. */
export const SENSITIVE_LOG_VALUE_PATTERN =
  /\beyJ[\w-]+(?:\.[\w-]+){2,4}\b|Bearer\s+\S+|[\w.+-]+@[\w-]+\.[\w.-]+|\+\d{7,15}\b/g;
