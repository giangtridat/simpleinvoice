/**
 * Production Next.js server over HTTPS for E2E.
 *
 * Why: the full 6-project matrix needs BOTH (a) a pre-compiled production build
 * (the dev server compiles on demand, so WebKit/mobile interact before hydration)
 * AND (b) HTTPS — the session cookie is `Secure` in production, which WebKit will
 * not send over http://localhost. `next start` has no HTTPS flag, so we run the
 * prod app through a tiny custom server with a self-signed cert (test-only).
 *
 * Usage: NODE_ENV=production node e2e/https-server.mjs   (after `next build`)
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:https";

import next from "next";

const PORT = Number(process.env.E2E_HTTPS_PORT ?? 3443);
const CERT_DIR = "e2e/.certs";
const KEY = `${CERT_DIR}/key.pem`;
const CERT = `${CERT_DIR}/cert.pem`;

if (!existsSync(KEY) || !existsSync(CERT)) {
  mkdirSync(CERT_DIR, { recursive: true });
  // Throw-away self-signed cert for localhost (git-ignored, scan-excluded).
  execFileSync("openssl", [
    "req", "-x509", "-newkey", "rsa:2048", "-nodes",
    "-keyout", KEY, "-out", CERT, "-days", "365", "-subj", "/CN=localhost",
  ]);
}

const app = next({ dev: false, hostname: "localhost", port: PORT });
const handle = app.getRequestHandler();

await app.prepare();
createServer({ key: readFileSync(KEY), cert: readFileSync(CERT) }, (req, res) => handle(req, res)).listen(
  PORT,
  () => console.log(`E2E HTTPS server ready on https://localhost:${PORT}`),
);
