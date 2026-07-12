import { describe, expect, it } from "vitest";

import { hasNoErrors, validateLoginInput } from "./validation";

describe("validateLoginInput", () => {
  it("accepts valid credentials", () => {
    const errors = validateLoginInput({ username: "someone", password: "secret1" }); // ALLOW_FAKE_SECRET
    expect(hasNoErrors(errors)).toBe(true);
  });

  it("requires a username", () => {
    const errors = validateLoginInput({ username: "   ", password: "secret1" }); // ALLOW_FAKE_SECRET
    expect(errors.username).toBeDefined();
  });

  it("requires a password and enforces a minimum length", () => {
    expect(validateLoginInput({ username: "someone", password: "" }).password).toBeDefined();
    expect(validateLoginInput({ username: "someone", password: "123" }).password).toContain(
      "at least",
    );
  });

  it("is safe against non-object / missing input from raw JSON", () => {
    expect(hasNoErrors(validateLoginInput(undefined))).toBe(false);
    expect(hasNoErrors(validateLoginInput(null))).toBe(false);
    expect(hasNoErrors(validateLoginInput("nope"))).toBe(false);
    expect(hasNoErrors(validateLoginInput({ username: 1, password: true }))).toBe(false);
  });
});
