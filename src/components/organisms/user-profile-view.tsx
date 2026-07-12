"use client";

import { Badge } from "@/components/atoms/badge";
import { QueryError } from "@/components/molecules/query-error";
import { formatDate } from "@/helpers/format";
import { useUserProfileQuery } from "@/page-actions/profile-actions";
import type { UserProfile } from "@/shared/user";

/** The upstream account-status value that means the account is in good standing. */
const ACTIVE_STATUS = "Active";

/** One label/value row in the profile details grid. */
function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-zinc-500 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm text-zinc-900">{value || "—"}</dd>
    </div>
  );
}

/** Yes/No pill for a verification flag (built on the generic Badge atom). */
function VerifiedBadge({ verified }: { verified: boolean }) {
  return (
    <Badge tone={verified ? "success" : "neutral"}>{verified ? "Verified" : "Not verified"}</Badge>
  );
}

function ProfileCard({ profile }: { profile: UserProfile }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-zinc-200 bg-white p-6">
        <div
          aria-hidden
          className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-900 text-base font-semibold text-white"
        >
          {(profile.firstName[0] ?? profile.fullName[0] ?? "?").toUpperCase()}
        </div>
        <div className="flex flex-col">
          <span className="text-lg font-semibold text-zinc-900">{profile.fullName || "—"}</span>
          <span className="text-sm text-zinc-500">{profile.mobileNumber || "—"}</span>
        </div>
        {profile.status ? (
          <div className="ml-auto">
            <Badge tone={profile.status === ACTIVE_STATUS ? "success" : "neutral"}>
              {profile.status}
            </Badge>
          </div>
        ) : null}
      </div>

      <section
        aria-labelledby="profile-details-heading"
        className="rounded-xl border border-zinc-200 bg-white p-6"
      >
        <h2 id="profile-details-heading" className="text-sm font-semibold text-zinc-900">
          Account details
        </h2>
        <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DetailRow label="Nickname" value={profile.nickName} />
          <DetailRow label="Customer ID (CIF)" value={profile.cif} />
          <DetailRow label="Last login" value={formatDate(profile.lastLoginAt)} />
          <div>
            <dt className="text-xs tracking-wide text-zinc-500 uppercase">Email</dt>
            <dd className="mt-1">
              <VerifiedBadge verified={profile.emailVerified} />
            </dd>
          </div>
          <div>
            <dt className="text-xs tracking-wide text-zinc-500 uppercase">Phone</dt>
            <dd className="mt-1">
              <VerifiedBadge verified={profile.phoneVerified} />
            </dd>
          </div>
        </dl>
      </section>

      <section
        aria-labelledby="profile-orgs-heading"
        className="rounded-xl border border-zinc-200 bg-white p-6"
      >
        <h2 id="profile-orgs-heading" className="text-sm font-semibold text-zinc-900">
          Organisations
        </h2>
        {profile.memberships.length > 0 ? (
          <ul className="mt-4 space-y-3">
            {profile.memberships.map((membership) => (
              <li
                key={membership.organisationId || membership.organisationName}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-zinc-100 bg-zinc-50 p-4"
              >
                <span className="font-medium text-zinc-900">
                  {membership.organisationName || "—"}
                </span>
                {membership.roleName ? <Badge>{membership.roleName}</Badge> : null}
                {membership.organisationRole ? (
                  <span className="text-xs text-zinc-500">{membership.organisationRole}</span>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-zinc-500">No organisations linked to this account.</p>
        )}
      </section>
    </div>
  );
}

/** Client orchestrator for the profile page: query + loading/error/data states. */
export function UserProfileView() {
  const query = useUserProfileQuery();

  const statusMessage = query.isError
    ? "Couldn't load your profile."
    : query.isPending
      ? "Loading profile…"
      : "Profile loaded.";

  return (
    <section aria-labelledby="profile-heading" className="flex flex-col gap-4">
      <h1 id="profile-heading" className="text-xl font-semibold text-zinc-900">
        My profile
      </h1>

      {/* Always-mounted live region so SR users hear loading/loaded/error changes. */}
      <p role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </p>

      {query.isError ? (
        <QueryError error={query.error} onRetry={query.refetch} />
      ) : query.isPending ? (
        <p className="py-12 text-center text-sm text-zinc-500">Loading profile…</p>
      ) : (
        <ProfileCard profile={query.data} />
      )}
    </section>
  );
}
