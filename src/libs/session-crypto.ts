/**
 * Pure JWE seal/open for the session payload — no cookie or framework I/O, so it
 * is unit-testable in isolation. The cookie wiring lives in `session.ts`.
 *
 * We ENCRYPT (JWE, dir + A256GCM) rather than sign (JWS/JWT) because the payload
 * carries real upstream credentials: a signed token's payload is readable by
 * anyone who sees the cookie value; JWE is unreadable without SESSION_SECRET.
 *
 * `server-only`: this module reads SESSION_SECRET and seals/opens the tokens, so it
 * must never reach the browser bundle — a client import fails the build (L2).
 */
import "server-only";

import { createHash } from "node:crypto";

import { EncryptJWT, jwtDecrypt } from "jose";

import { SESSION_MAX_AGE_SECONDS } from "@/constants/cookie-constants";
import type { SessionPayload } from "@/shared/type";

/**
 * JWE algorithm/encryption. `dir` = the derived key IS the content-encryption key
 * (symmetric, single-app — no key wrapping). `A256GCM` = AES-256 in GCM, an AEAD
 * that provides confidentiality AND a built-in auth tag, so tampering is detected
 * on decrypt (no separate signature needed). See the module note above.
 */
const JWE_KEY_ALGORITHM = "dir";
const JWE_CONTENT_ENCRYPTION = "A256GCM";

/** Minimum SESSION_SECRET length (chars). A256GCM needs a 256-bit (32-byte) key. */
const MIN_SESSION_SECRET_LENGTH = 32;

/**
 * Derives the 32-byte A256GCM key from SESSION_SECRET, memoized per secret value.
 * The secret is static in production, so this avoids re-hashing on every
 * seal/open (two decrypts per authenticated request). Keyed by the secret string
 * so a change (e.g. in tests / rotation) re-derives.
 */
let cachedKey: { secret: string; key: Uint8Array } | null = null;

function getEncryptionKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SESSION_SECRET_LENGTH) {
    throw new Error(
      `SESSION_SECRET is missing or too short (need ${MIN_SESSION_SECRET_LENGTH}+ chars, e.g. \`openssl rand -base64 32\`).`,
    );
  }
  if (cachedKey?.secret !== secret) {
    cachedKey = { secret, key: new Uint8Array(createHash("sha256").update(secret).digest()) };
  }
  return cachedKey.key;
}

/** Encrypts a session payload into a compact JWE string. */
export async function sealSession(payload: SessionPayload): Promise<string> {
  // The JWE `exp` is the SESSION lifetime, NOT the access token's `expiresAt`.
  // Tying it to the access token would kill the cookie at the 1h expiry, so the
  // refresh token could never renew a normally-expired token. See cookie-constants.
  const sessionExpiry = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  return new EncryptJWT({
    userId: payload.userId,
    accessToken: payload.accessToken,
    refreshToken: payload.refreshToken,
    orgToken: payload.orgToken,
    organisationId: payload.organisationId,
    userName: payload.userName,
    expiresAt: payload.expiresAt,
  })
    .setProtectedHeader({ alg: JWE_KEY_ALGORITHM, enc: JWE_CONTENT_ENCRYPTION })
    .setIssuedAt()
    .setExpirationTime(sessionExpiry)
    .encrypt(getEncryptionKey());
}

/**
 * Decrypts and validates a JWE session string. Returns null on ANY failure
 * (tampering, wrong key, expired, malformed) — callers treat null as "no session".
 */
export async function openSession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtDecrypt(token, getEncryptionKey());
    if (
      typeof payload.userId !== "string" ||
      typeof payload.accessToken !== "string" ||
      typeof payload.refreshToken !== "string" ||
      typeof payload.orgToken !== "string" ||
      typeof payload.organisationId !== "string" ||
      typeof payload.userName !== "string" ||
      typeof payload.expiresAt !== "number"
    ) {
      return null;
    }
    return {
      userId: payload.userId,
      accessToken: payload.accessToken,
      refreshToken: payload.refreshToken,
      orgToken: payload.orgToken,
      organisationId: payload.organisationId,
      userName: payload.userName,
      expiresAt: payload.expiresAt,
    };
  } catch {
    return null;
  }
}
