/**
 * SERVER-ONLY session cookie layer. Reads/writes the httpOnly, JWE-encrypted
 * `si_session` cookie. Crypto lives in `session-crypto.ts`; this file only wires
 * it to the Next.js cookie store.
 */
import "server-only";

import { cookies } from "next/headers";

import { buildSessionCookieOptions, SESSION_COOKIE_NAME } from "@/constants/cookie-constants";
import type { SessionPayload } from "@/shared/type";

import { openSession, sealSession } from "./session-crypto";

/** Returns the decrypted session, or null if absent/invalid/expired. */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return openSession(token);
}

/**
 * Encrypts and stores the session. `tokenLifetimeSeconds` (from the upstream
 * token's `expires_in`) drives the cookie maxAge so the cookie never outlives
 * the access token.
 */
export async function setSession(
  payload: SessionPayload,
  tokenLifetimeSeconds: number,
): Promise<void> {
  const token = await sealSession(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions(tokenLifetimeSeconds));
}

/** Clears the session cookie (logout, or when a stored session is invalid). */
export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    ...buildSessionCookieOptions(),
    maxAge: 0,
  });
}
