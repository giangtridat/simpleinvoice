/**
 * GET /api/invoices — authenticated invoice list (search/sort/filter/paginate).
 *
 * The proxy already validated the session; we re-read it here (defense in depth)
 * and re-validate/whitelist EVERY query param server-side before forwarding to
 * the invoice-service. No raw client string reaches the upstream URL. Tokens stay
 * server-side; the browser gets only normalized JSON.
 */
import type { NextRequest } from "next/server";

import { HTTP_STATUS } from "@/constants/http-constants";
import { ERROR_CODES, getErrorMessage } from "@/constants/message-constants";
import { parseInvoiceListQuery } from "@/helpers/invoice-query";
import { normalizeCreateInvoiceInput, validateCreateInvoiceInput } from "@/helpers/invoice-create";
import { hasNoErrors } from "@/helpers/validation";
import { jsonNoStore } from "@/libs/api-response";
import { bffErrorResponse } from "@/libs/bff-error";
import { logger } from "@/libs/logger";
import { invoiceCreateRateLimiter } from "@/libs/rate-limit";
import { isSameOrigin } from "@/libs/request-security";
import { createInvoice, fetchInvoices } from "@/libs/services/invoice-service";
import { getSession } from "@/libs/session";
import { callWithSession } from "@/libs/upstream-request";

export async function GET(request: NextRequest): Promise<Response> {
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

  const params = parseInvoiceListQuery(request.nextUrl.searchParams);

  try {
    // callWithSession renews the token on a 401 (refresh grant) and retries once;
    // it clears the cookie only if renewal is impossible.
    const result = await callWithSession(session, (activeSession) =>
      fetchInvoices(activeSession, params),
    );
    return jsonNoStore(result);
  } catch (error) {
    return bffErrorResponse(error, "GET /api/invoices");
  }
}

function errorResponse(status: number, fields?: Record<string, string>): Response {
  return Response.json(
    {
      error: {
        code: ERROR_CODES.VALIDATION_FAILED,
        message: getErrorMessage(ERROR_CODES.VALIDATION_FAILED),
      },
      ...(fields ? { fields } : {}),
    },
    { status },
  );
}

/** POST /api/invoices — CSRF → session → JSON/schema validation → upstream. */
export async function POST(request: NextRequest): Promise<Response> {
  if (!isSameOrigin(request)) {
    return Response.json(
      { error: { code: ERROR_CODES.FORBIDDEN, message: getErrorMessage(ERROR_CODES.FORBIDDEN) } },
      { status: HTTP_STATUS.FORBIDDEN },
    );
  }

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

  // Throttle the state-changing create per user (independent of the login limiter).
  // The action is rate-limited itself, so a success does NOT reset the counter.
  const rateLimit = invoiceCreateRateLimiter.check(`create:${session.userId}`);
  if (!rateLimit.allowed) {
    logger.audit("INVOICE_CREATE_RATE_LIMITED", {
      userId: session.userId,
      organisationId: session.organisationId,
    });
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
    return errorResponse(HTTP_STATUS.BAD_REQUEST);
  }
  const fields = validateCreateInvoiceInput(body);
  if (!hasNoErrors(fields)) return errorResponse(HTTP_STATUS.BAD_REQUEST, fields);
  const input = normalizeCreateInvoiceInput(body);

  try {
    const result = await callWithSession(session, (activeSession) =>
      createInvoice(activeSession, input),
    );
    logger.audit("INVOICE_CREATED", {
      userId: session.userId,
      organisationId: session.organisationId,
      invoiceNumber: result.invoiceNumber,
      invoiceReference: result.invoiceReference,
    });
    return jsonNoStore(result, { status: HTTP_STATUS.OK });
  } catch (error) {
    return bffErrorResponse(error, "POST /api/invoices");
  }
}
