// Test stub for the `server-only` marker package. In the app, importing
// `server-only` from a client bundle fails the build; in unit tests there is no
// such bundle, so we alias it to this no-op (see vitest.config.ts) to allow
// server modules (session, auth-service, upstream-client) to be imported.
export {};
