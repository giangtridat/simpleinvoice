#!/bin/bash
# Secret scan — runs automatically on the Stop hook (end of every Claude task)
# and manually via `pnpm security:scan`.
# Scans the whole repo for hardcoded credentials. Exit 2 blocks Claude from
# finishing until the leak is removed. Fails CLOSED.

# Fail closed: if we cannot reach the repo root, block rather than pass silently.
cd "$(dirname "$0")/../.." || {
  echo "SECRET SCAN: cannot cd to repo root — blocking by default." >&2
  exit 2
}

# Scan the ENTIRE repo (whitelisting paths lets secrets in new/root files slip
# through); noise dirs and the git-ignored .env* files are excluded below.
SCAN_ROOT="."
FINDINGS_FILE=$(mktemp)

# Patterns for things that must never be hardcoded in the repo. Assignment
# patterns require a QUOTED string literal value — a real hardcoded secret in
# code is a string literal, whereas `client_secret: fn()`, `x = CONST`, or
# `record.password === "..."` are legitimate references, not secrets.
PATTERNS=(
  'eyJ[A-Za-z0-9_-]{15,}(\.[A-Za-z0-9_-]{6,}){2,4}'                  # JWT/JWE (3-5 segments)
  '(client_secret|clientSecret)["'"'"'`]?\s*[:=]\s*["'"'"'`][A-Za-z0-9_-]{16,}'
  '(password|passwd|SANDBOX_PASSWORD)["'"'"'`]?\s*[:=]\s*["'"'"'`][^"'"'"'`\n]{6,}["'"'"'`]'
  '(SESSION_SECRET|CLIENT_SECRET)["'"'"'`]?\s*[:=]\s*["'"'"'`][^"'"'"'`\n]{8,}'
  'Authorization["'"'"'`]?\s*[:=]\s*["'"'"'`]?Bearer\s+[A-Za-z0-9]'
  'NEXT_PUBLIC_[A-Z_]*(SECRET|TOKEN|PASSWORD|KEY)'                   # secret leaked to client bundle
  '-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----'
  '\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{16,}'                        # Stripe-style API keys
  '\bghp_[A-Za-z0-9]{30,}'                                           # GitHub personal access token
  '\b(aws_secret_access_key|AKIA[0-9A-Z]{16})\b'                     # AWS credentials
  '(api[_-]?key|apikey|access[_-]?key|secret[_-]?key)["'"'"'`]?\s*[:=]\s*["'"'"'`][A-Za-z0-9_\-]{16,}'
)

for pattern in "${PATTERNS[@]}"; do
  # `-e "$pattern"` is REQUIRED: patterns beginning with `-` (e.g. the private
  # key header) are otherwise parsed by grep as options and silently skipped.
  # `.env*` files are git-ignored real secrets — excluded (the repo must not be
  # blocked by the developer's own local env file); everything else is scanned.
  grep -rInE \
    --exclude-dir=node_modules --exclude-dir=.next --exclude-dir=.git \
    --exclude-dir=coverage --exclude-dir=playwright-report --exclude-dir=test-results \
    --exclude-dir=.auth --exclude-dir=.certs \
    --exclude='*.lock' --exclude='pnpm-lock.yaml' --exclude='secret-scan.sh' \
    --exclude='.env' --exclude='.env.*' \
    -e "$pattern" "$SCAN_ROOT" >> "$FINDINGS_FILE" 2>/dev/null
done

# Allow-list: test fixtures explicitly marked as fake.
FILTERED=$(grep -v 'ALLOW_FAKE_SECRET' "$FINDINGS_FILE" | sort -u)
rm -f "$FINDINGS_FILE"

if [ -n "$FILTERED" ]; then
  {
    echo "SECRET SCAN FAILED — potential hardcoded credentials found:"
    echo "$FILTERED" | head -20
    echo ""
    echo "Remove the secret (move it to .env.local and read via process.env"
    echo "on the server). If it is a deliberately fake test fixture, add a"
    echo "comment containing ALLOW_FAKE_SECRET on the same line."
  } >&2
  exit 2
fi

echo "Secret scan: clean."
exit 0
