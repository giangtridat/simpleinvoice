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
import { jsonNoStore } from "@/libs/api-response";
import { bffErrorResponse } from "@/libs/bff-error";
import { fetchInvoices } from "@/libs/services/invoice-service";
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
    return bffErrorResponse(error);
  }
}
