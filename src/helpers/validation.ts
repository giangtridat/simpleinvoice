/**
 * Pure validation helpers shared by client forms (UX) and server handlers
 * (the real gate). The server MUST re-run these — client validation is only UX.
 */

import { MIN_PASSWORD_LENGTH, VALIDATION_MESSAGES } from "@/constants/message-constants";

export interface LoginInput {
  username: string;
  password: string;
}

/** Per-field error messages, keyed by field name. Empty object = valid. */
export type FieldErrors<TFields extends string> = Partial<Record<TFields, string>>;

/**
 * Validates login input. Returns field errors (empty object when valid).
 * `input` is `unknown` because on the server it comes straight from JSON.
 */
export function validateLoginInput(input: unknown): FieldErrors<keyof LoginInput> {
  const errors: FieldErrors<keyof LoginInput> = {};
  const record = (input ?? {}) as Record<string, unknown>;
  const username = typeof record.username === "string" ? record.username.trim() : "";
  const password = typeof record.password === "string" ? record.password : "";

  if (!username) {
    errors.username = VALIDATION_MESSAGES.USERNAME_REQUIRED;
  }
  if (!password) {
    errors.password = VALIDATION_MESSAGES.PASSWORD_REQUIRED;
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = VALIDATION_MESSAGES.PASSWORD_TOO_SHORT;
  }

  return errors;
}

/** Convenience: true when there are no field errors. */
export function hasNoErrors<TFields extends string>(errors: FieldErrors<TFields>): boolean {
  return Object.keys(errors).length === 0;
}
