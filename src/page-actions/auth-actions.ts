"use client";

import { useMutation } from "@tanstack/react-query";

import { AUTH_SYNC_EVENTS, AUTH_SYNC_STORAGE_KEY, BFF_API_ROUTES } from "@/constants/app-constants";
import type { LoginInput } from "@/helpers/validation";
import { bffApiClient } from "@/libs/api-handler";
import { SUPPRESS_ERROR_TOAST } from "@/libs/query-meta";

export interface AuthUser {
  name: string;
  organisationId: string;
}

interface LoginResponse {
  user: AuthUser;
}

/** Broadcasts an auth event to other tabs (via a `storage` event). No token. */
function broadcastAuthEvent(event: (typeof AUTH_SYNC_EVENTS)[keyof typeof AUTH_SYNC_EVENTS]): void {
  try {
    window.localStorage.setItem(AUTH_SYNC_STORAGE_KEY, `${event}:${Date.now()}`);
  } catch {
    // localStorage may be unavailable (private mode / disabled) — sync is best-effort.
  }
}

/** Calls the BFF login endpoint. Returns the user (never a token). */
export async function loginRequest(input: LoginInput): Promise<AuthUser> {
  const { data } = await bffApiClient.post<LoginResponse>(BFF_API_ROUTES.LOGIN, input);
  broadcastAuthEvent(AUTH_SYNC_EVENTS.LOGIN);
  return data.user;
}

/** Calls the BFF logout endpoint and tells other tabs to sign out too. */
export async function logoutRequest(): Promise<void> {
  await bffApiClient.post(BFF_API_ROUTES.LOGOUT);
  broadcastAuthEvent(AUTH_SYNC_EVENTS.LOGOUT);
}

/** react-query mutation for the login form. */
export function useLoginMutation() {
  return useMutation<AuthUser, unknown, LoginInput>({
    mutationFn: loginRequest,
    // The login form shows its own inline error → skip the global error toast.
    meta: SUPPRESS_ERROR_TOAST,
  });
}
