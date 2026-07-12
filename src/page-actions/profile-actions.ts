"use client";

import { useQuery } from "@tanstack/react-query";

import { BFF_API_ROUTES } from "@/constants/app-constants";
import { bffApiClient } from "@/libs/api-handler";
import { SUPPRESS_ERROR_TOAST } from "@/libs/query-meta";
import type { UserProfile } from "@/shared/user";

/** Query-key factory for the profile cache. */
export const profileKeys = {
  all: ["profile"] as const,
  me: () => [...profileKeys.all, "me"] as const,
};

/** Fetches the current user's profile from the BFF. */
export async function fetchUserProfile(): Promise<UserProfile> {
  const { data } = await bffApiClient.get<UserProfile>(BFF_API_ROUTES.PROFILE);
  return data;
}

/** react-query hook for the profile. Profile data changes rarely → longer stale time. */
export function useUserProfileQuery() {
  return useQuery({
    queryKey: profileKeys.me(),
    queryFn: fetchUserProfile,
    staleTime: 5 * 60_000,
    // The profile view shows its own inline "Alert + Retry" → skip the global toast.
    meta: SUPPRESS_ERROR_TOAST,
  });
}
