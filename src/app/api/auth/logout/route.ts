/**
 * POST /api/auth/logout — clears the session cookie so the token can't be reused.
 * Requires same-origin (CSRF). Idempotent: succeeds even if already logged out.
 */
import { logger } from "@/libs/logger";
import { isSameOrigin } from "@/libs/request-security";
import { clearSession } from "@/libs/session";
import { HTTP_STATUS } from "@/constants/http-constants";
import { ERROR_CODES, getErrorMessage, SUCCESS_MESSAGES } from "@/constants/message-constants";

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return Response.json(
      { error: { code: ERROR_CODES.FORBIDDEN, message: getErrorMessage(ERROR_CODES.FORBIDDEN) } },
      { status: HTTP_STATUS.FORBIDDEN },
    );
  }

  await clearSession();
  logger.audit("LOGOUT");
  return Response.json({ message: SUCCESS_MESSAGES.LOGGED_OUT });
}
