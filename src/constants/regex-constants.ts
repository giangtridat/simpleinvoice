/** Shared, named regular expressions used across application boundaries. */

/** Strict ISO calendar-date shape; semantic validity is checked separately. */
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Conservative form-validation patterns; semantic/length checks run separately. */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const E164_MOBILE_PATTERN = /^\+[1-9]\d{7,14}$/;
export const ISO_COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/;

/** UK bank sort code: three hyphen-separated pairs of digits, e.g. `09-01-01`. */
export const SORT_CODE_PATTERN = /^\d{2}-\d{2}-\d{2}$/;
/** Bank account number: 6–18 digits, no spaces or separators. */
export const ACCOUNT_NUMBER_PATTERN = /^\d{6,18}$/;

/**
 * Plain-decimal amounts — reject sign, hex (`0x10`), and exponential (`1e3`)
 * notation that `Number()` would otherwise silently accept on a raw JSON body.
 * Quantity allows up to 3 dp; a monetary rate is capped at 2 dp.
 */
export const QUANTITY_PATTERN = /^\d+(\.\d{1,3})?$/;
export const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;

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
