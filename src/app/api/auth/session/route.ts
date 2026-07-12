/**
 * GET /api/auth/session — returns the current user (no tokens). If the cookie is
 * present but invalid/expired, we clear it and return 401 so the client redirects
 * to /login. The browser learns only { user }, never a token.
 */
import { clearSession, getSession } from "@/libs/session";
import { jsonNoStore } from "@/libs/api-response";
import { HTTP_STATUS } from "@/constants/http-constants";
import { ERROR_CODES, getErrorMessage } from "@/constants/message-constants";

export async function GET(): Promise<Response> {
  const session = await getSession();

  if (!session) {
    await clearSession();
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

  return jsonNoStore({
    user: { name: session.userName, organisationId: session.organisationId },
  });
}
