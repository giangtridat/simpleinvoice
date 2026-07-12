/**
 * Pure JWE seal/open for the session payload — no cookie or framework I/O, so it
 * is unit-testable in isolation. The cookie wiring lives in `session.ts`.
 *
 * We ENCRYPT (JWE, dir + A256GCM) rather than sign (JWS/JWT) because the payload
 * carries real upstream credentials: a signed token's payload is readable by
 * anyone who sees the cookie value; JWE is unreadable without SESSION_SECRET.
 */
import { createHash } from "node:crypto";

import { EncryptJWT, jwtDecrypt } from "jose";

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

/** Derives the 32-byte A256GCM key from SESSION_SECRET. */
function getEncryptionKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SESSION_SECRET_LENGTH) {
    throw new Error(
      `SESSION_SECRET is missing or too short (need ${MIN_SESSION_SECRET_LENGTH}+ chars, e.g. \`openssl rand -base64 32\`).`,
    );
  }
  return new Uint8Array(createHash("sha256").update(secret).digest());
}

/** Encrypts a session payload into a compact JWE string. */
export async function sealSession(payload: SessionPayload): Promise<string> {
  return new EncryptJWT({
    accessToken: payload.accessToken,
    orgToken: payload.orgToken,
    organisationId: payload.organisationId,
    userName: payload.userName,
    expiresAt: payload.expiresAt,
  })
    .setProtectedHeader({ alg: JWE_KEY_ALGORITHM, enc: JWE_CONTENT_ENCRYPTION })
    .setIssuedAt()
    .setExpirationTime(payload.expiresAt)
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
      typeof payload.accessToken !== "string" ||
      typeof payload.orgToken !== "string" ||
      typeof payload.organisationId !== "string" ||
      typeof payload.userName !== "string" ||
      typeof payload.expiresAt !== "number"
    ) {
      return null;
    }
    return {
      accessToken: payload.accessToken,
      orgToken: payload.orgToken,
      organisationId: payload.organisationId,
      userName: payload.userName,
      expiresAt: payload.expiresAt,
    };
  } catch {
    return null;
  }
}
