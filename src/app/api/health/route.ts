/**
 * Unauthenticated liveness probe. Returns 200 so tooling (E2E web server
 * readiness, uptime checks) has a stable public endpoint that does not depend
 * on a session. Exposes no internal state.
 */
import { HTTP_STATUS } from "@/constants/http-constants";

export const dynamic = "force-dynamic";

export function GET(): Response {
  return Response.json({ status: "ok" }, { status: HTTP_STATUS.OK });
}
