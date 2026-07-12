/**
 * SERVER-ONLY profile service. Fetches the logged-in user's profile from
 * 101 Digital (`/membership-service/1.0.0/users/me`) and normalizes it into the
 * browser-safe `UserProfile`.
 *
 * SECURITY: the raw upstream response carries the membership `token` (the
 * org-token) and other internals. `normalizeUserProfile` maps ONLY the safe,
 * display fields — the token never leaves this module, so it can't reach the BFF
 * response or the browser.
 */
import "server-only";

import { UPSTREAM_ENDPOINTS } from "@/constants/api-constants";
import type { SessionPayload } from "@/shared/type";
import type { MembershipSummary, UserProfile } from "@/shared/user";

import { buildUpstreamAuthHeaders, getApiBaseUrl, upstreamApiClient } from "../upstream-client";

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}
function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Reads a `listCustomFields` boolean flag (stored as the string "true"/"false"). */
function readCustomFlag(fields: unknown, key: string): boolean {
  const list = Array.isArray(fields) ? fields : [];
  const match = list.find((field) => asRecord(field).customKey === key);
  return asString(asRecord(match).customValue).toLowerCase() === "true";
}

/** Maps one raw membership, dropping the `token` and any other credential. */
function normalizeMembership(raw: unknown): MembershipSummary {
  const membership = asRecord(raw);
  return {
    organisationId: asString(membership.organisationId),
    organisationName: asString(membership.organisationName),
    roleName: asString(membership.roleName),
    organisationRole: asString(membership.organisationRole),
  };
}

/** Normalizes the `users/me` envelope (tolerant of `{data:{…}}` or a flat body). */
export function normalizeUserProfile(data: unknown): UserProfile {
  const body = asRecord(asRecord(data).data ?? data);
  const memberships = Array.isArray(body.memberships) ? body.memberships : [];
  return {
    fullName:
      asString(body.fullName) || `${asString(body.firstName)} ${asString(body.lastName)}`.trim(),
    firstName: asString(body.firstName),
    lastName: asString(body.lastName),
    nickName: asString(body.nickName),
    mobileNumber: asString(body.mobileNumber),
    status: asString(body.status),
    lastLoginAt: asString(body.lastLoginAt),
    cif: asString(body.cif),
    emailVerified: readCustomFlag(body.listCustomFields, "emailVerified"),
    phoneVerified: readCustomFlag(body.listCustomFields, "phoneVerified"),
    memberships: memberships.map(normalizeMembership),
  };
}

export async function fetchUserProfile(session: SessionPayload): Promise<UserProfile> {
  const url = `${getApiBaseUrl()}${UPSTREAM_ENDPOINTS.USER_PROFILE}`;
  const response = await upstreamApiClient.get(url, {
    headers: buildUpstreamAuthHeaders(session),
  });
  return normalizeUserProfile(response.data);
}
