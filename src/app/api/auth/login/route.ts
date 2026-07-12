/**
 * POST /api/auth/login — BFF login endpoint.
 *
 * Order matters: CSRF (same-origin) → rate limit → validate → authenticate →
 * set session cookie. On a bad credential we return a GENERIC
 * INVALID_CREDENTIALS (NOT the status-based normalizer, which would say
 * "UNAUTHENTICATED") and never reveal whether the user exists.
 */
import { jsonNoStore } from "@/libs/api-response";
import { authenticate, UpstreamUnavailableError } from "@/libs/auth-service";
import { logger } from "@/libs/logger";
import { checkRateLimit, resetRateLimit } from "@/libs/rate-limit";
import { getClientIp, isSameOrigin } from "@/libs/request-security";
import { setSession } from "@/libs/session";
import { HTTP_STATUS } from "@/constants/http-constants";
import { ERROR_CODES, getErrorMessage, type ErrorCode } from "@/constants/message-constants";
import { hasNoErrors, validateLoginInput } from "@/helpers/validation";

function errorResponse(code: ErrorCode, status: number, extra?: object) {
  return Response.json({ error: { code, message: getErrorMessage(code) }, ...extra }, { status });
}

export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) {
    return errorResponse(ERROR_CODES.FORBIDDEN, HTTP_STATUS.FORBIDDEN);
  }

  const clientIp = getClientIp(request);
  const rateLimit = checkRateLimit(`login:${clientIp}`);
  if (!rateLimit.allowed) {
    logger.audit("LOGIN_RATE_LIMITED", { clientIp });
    return Response.json(
      {
        error: {
          code: ERROR_CODES.RATE_LIMITED,
          message: getErrorMessage(ERROR_CODES.RATE_LIMITED),
        },
      },
      {
        status: HTTP_STATUS.TOO_MANY_REQUESTS,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse(ERROR_CODES.VALIDATION_FAILED, HTTP_STATUS.BAD_REQUEST);
  }

  const fieldErrors = validateLoginInput(body);
  if (!hasNoErrors(fieldErrors)) {
    return errorResponse(ERROR_CODES.VALIDATION_FAILED, HTTP_STATUS.BAD_REQUEST, {
      fields: fieldErrors,
    });
  }

  const { username, password } = body as { username: string; password: string };

  try {
    const session = await authenticate(username.trim(), password);
    await setSession(session);
    // Pass this attempt's exact timestamp so the global backstop removes the RIGHT
    // entry (not the newest — which could be a concurrent request's). See rate-limit.
    resetRateLimit(`login:${clientIp}`, rateLimit.recordedAt);
    // Audit with the non-PII user id + org id — NEVER the user's name/phone
    // (the logger's redaction doesn't cover names or `+`-less phone numbers).
    logger.audit("LOGIN_SUCCESS", {
      userId: session.userId,
      organisationId: session.organisationId,
    });

    return jsonNoStore({
      user: { name: session.userName, organisationId: session.organisationId },
    });
  } catch (error) {
    // Upstream down / server misconfigured → "service unavailable" (not the
    // misleading "invalid credentials"). Both messages stay generic.
    if (error instanceof UpstreamUnavailableError) {
      logger.audit("LOGIN_UPSTREAM_ERROR", { clientIp, reason: error.message });
      return errorResponse(ERROR_CODES.UPSTREAM_UNAVAILABLE, HTTP_STATUS.SERVICE_UNAVAILABLE);
    }
    // Bad credentials — do NOT leak upstream detail or user existence.
    logger.audit("LOGIN_FAILURE", { clientIp, reason: (error as Error)?.message });
    return errorResponse(ERROR_CODES.INVALID_CREDENTIALS, HTTP_STATUS.UNAUTHORIZED);
  }
}
