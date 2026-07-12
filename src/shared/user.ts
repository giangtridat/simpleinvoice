/**
 * User-profile feature types. Co-located with the feature (per the scalability
 * roadmap) rather than in the cross-cutting `shared/type.ts`.
 *
 * SECURITY: this is the shape the BFF returns to the BROWSER. It deliberately
 * OMITS the membership `token` (org-token) and every other credential — the
 * profile service strips them during normalization. Never add a token field here.
 */

/** One organisation the user belongs to (token intentionally excluded). */
export interface MembershipSummary {
  organisationId: string;
  organisationName: string;
  roleName: string;
  organisationRole: string;
}

/** Normalized, browser-safe user profile from `/membership-service/.../users/me`. */
export interface UserProfile {
  fullName: string;
  firstName: string;
  lastName: string;
  nickName: string;
  mobileNumber: string;
  status: string;
  lastLoginAt: string; // ISO datetime string
  cif: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  memberships: MembershipSummary[];
}
