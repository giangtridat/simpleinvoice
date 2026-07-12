/**
 * SERVER-ONLY session cookie layer. Reads/writes the httpOnly, JWE-encrypted
 * `si_session` cookie. Crypto lives in `session-crypto.ts`; this file only wires
 * it to the Next.js cookie store.
 */
import "server-only";

import { cookies } from "next/headers";

import { buildSessionCookieOptions, SESSION_COOKIE_NAME } from "@/constants/cookie-constants";
import type { SessionPayload } from "@/shared/type";

import { logger } from "./logger";
import { openSession, sealSession } from "./session-crypto";

/**
 * Browsers silently drop a cookie whose value exceeds ~4096 bytes. If the sealed
 * session ever approaches that (upstream JWT sizes are outside our control), the
 * set "succeeds" server-side but the next request arrives with no cookie → an
 * un-debuggable login loop. Warn loudly before that happens instead.
 */
const SESSION_COOKIE_SIZE_WARN_BYTES = 3800;

/** Returns the decrypted session, or null if absent/invalid/expired. */
export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return openSession(token);
}

/**
 * Encrypts and stores the session. The cookie `maxAge` and the JWE `exp` are the
 * fixed SESSION lifetime (NOT the access token's — see cookie-constants), so the
 * refresh token can renew a normally-expired access token without a re-login.
 * Called on login AND on every silent refresh, giving a sliding idle timeout.
 */
export async function setSession(payload: SessionPayload): Promise<void> {
  const token = await sealSession(payload);
  const tokenBytes = Buffer.byteLength(token);
  if (tokenBytes > SESSION_COOKIE_SIZE_WARN_BYTES) {
    // No token value in the log — only its size (see logger redaction rules).
    logger.error("Session cookie is approaching the browser size limit", {
      bytes: tokenBytes,
      limit: 4096,
    });
  }
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions());
}

/** Clears the session cookie (logout, or when a stored session is invalid). */
export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    ...buildSessionCookieOptions(),
    maxAge: 0,
  });
}
