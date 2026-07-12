import { describe, expect, it } from "vitest";

import {
  ERROR_CODES,
  ERROR_MESSAGES,
  errorCodeForHttpStatus,
  getErrorMessage,
} from "./message-constants";

describe("message registry", () => {
  it("has a message for every error code", () => {
    for (const code of Object.values(ERROR_CODES)) {
      expect(ERROR_MESSAGES[code]).toBeTruthy();
    }
  });

  it("maps HTTP statuses to safe error codes", () => {
    expect(errorCodeForHttpStatus(400)).toBe(ERROR_CODES.VALIDATION_FAILED);
    expect(errorCodeForHttpStatus(422)).toBe(ERROR_CODES.VALIDATION_FAILED);
    expect(errorCodeForHttpStatus(401)).toBe(ERROR_CODES.UNAUTHENTICATED);
    expect(errorCodeForHttpStatus(403)).toBe(ERROR_CODES.FORBIDDEN);
    expect(errorCodeForHttpStatus(404)).toBe(ERROR_CODES.NOT_FOUND);
    expect(errorCodeForHttpStatus(429)).toBe(ERROR_CODES.RATE_LIMITED);
    expect(errorCodeForHttpStatus(500)).toBe(ERROR_CODES.UPSTREAM_UNAVAILABLE);
    expect(errorCodeForHttpStatus(503)).toBe(ERROR_CODES.UPSTREAM_UNAVAILABLE);
    expect(errorCodeForHttpStatus(418)).toBe(ERROR_CODES.UNKNOWN); // unmapped 4xx
    expect(errorCodeForHttpStatus(undefined)).toBe(ERROR_CODES.NETWORK_ERROR);
  });

  it("never surfaces upstream text — messages are from the registry only", () => {
    expect(getErrorMessage(ERROR_CODES.INVALID_CREDENTIALS)).toBe("Invalid username or password.");
  });

  it("falls back to the UNKNOWN message for an unmapped code", () => {
    // @ts-expect-error — intentionally passing an invalid code.
    expect(getErrorMessage("NOT_A_REAL_CODE")).toBe(ERROR_MESSAGES.UNKNOWN);
  });
});
