/**
 * GET /api/profile — the logged-in user's profile.
 *
 * The proxy already validated the session; we re-read it here (defense in depth),
 * fetch the profile server-side, and return only the normalized, token-free
 * `UserProfile`. On an upstream 401/403 we clear the dead session cookie so the
 * client's /login redirect isn't bounced back by the proxy (redirect loop).
 */
import { HTTP_STATUS } from "@/constants/http-constants";
import { ERROR_CODES, getErrorMessage } from "@/constants/message-constants";
import { jsonNoStore } from "@/libs/api-response";
import { bffErrorResponse } from "@/libs/bff-error";
import { fetchUserProfile } from "@/libs/services/profile-service";
import { getSession } from "@/libs/session";
import { callWithSession } from "@/libs/upstream-request";

export async function GET(): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return Response.json(
      {
        error: {
          code: ERROR_CODES.SESSION_EXPIRED,
          message: getErrorMessage(ERROR_CODES.SESSION_EXPIRED),
        },
      },
      { status: HTTP_STATUS.UNAUTHORIZED },
    );
  }

  try {
    const profile = await callWithSession(session, (activeSession) =>
      fetchUserProfile(activeSession),
    );
    return jsonNoStore(profile);
  } catch (error) {
    return bffErrorResponse(error, "GET /api/profile");
  }
}
