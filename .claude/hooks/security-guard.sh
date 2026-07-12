#!/bin/bash
# PreToolUse guard — runs BEFORE Bash/Read/Edit/Write/NotebookEdit/Grep/Glob.
# Blocks (exit 2) attempts to (1) read/modify secret files (.env*, keys, certs)
# via ANY tool or command, or (2) run destructive/exfiltration-prone commands.
# Exit 0 = allow, exit 2 = block. Fails CLOSED: anything it cannot evaluate is blocked.

# Fail closed if the interpreter is unavailable (otherwise a non-2 exit = allow).
if ! command -v python3 >/dev/null 2>&1; then
  echo "SECURITY GUARD: python3 unavailable — cannot evaluate the tool call, blocking." >&2
  exit 2
fi

HOOK_INPUT=$(cat)
export HOOK_INPUT

python3 - <<'PY'
import json, os, re, sys

try:
    payload = json.loads(os.environ["HOOK_INPUT"])
except Exception:
    print("SECURITY GUARD: could not parse hook payload — blocking by default.", file=sys.stderr)
    sys.exit(2)

tool = payload.get("tool_name", "")
tool_input = payload.get("tool_input", {}) or {}

READ_LIKE_TOOLS = {"Read", "Edit", "Write", "NotebookEdit", "Grep", "Glob"}

# A secret file referenced anywhere in a command. A `.env` dotfile is flagged the
# moment `.env` appears at a shell boundary (start, whitespace, quote, redirection,
# pipe, `/`, `$`, `{`, `}`, `,`) — with NO trailing-boundary requirement, so globs
# and partial names still match: `.env*`, `.env.lo*`, `.env.?ocal`, `$PWD/.env.local`,
# `.env."local"`. `process.env` / `import.meta.env` are NOT matched because `.env`
# there is preceded by a word char, not a boundary. `.env.example` is scrubbed first.
# Key/cert files are matched as `<name>.<ext>` (globs after the ext still match).
SECRET_PATH_IN_CMD = re.compile(
    r"""(?:^|[\s=<>|&;:,"'`()$/{}])       # leading shell boundary (incl / $ { } ,)
        (?:
            \.env                          # .env, .env.local, .env*, .env.?ocal ...
          | [\w.$~{}*?\[\]-]+\.(?:pem|key|p12|pfx)\b   # name.pem/.key/.p12/.pfx (+globs)
          | id_rsa | id_ed25519
        )
    """,
    re.I | re.X,
)


def is_secret_path(candidate: str) -> bool:
    """True if the string is a filesystem path pointing at a secret file."""
    if not candidate:
        return False
    basename = candidate.replace("\\", "/").split("/")[-1].lower()
    if basename == ".env.example":  # committed template — safe to read
        return False
    if basename.startswith(".env"):
        return True
    if re.search(r"(^|/)\.env(\.[\w.-]+)?$", candidate, re.I):
        return True
    if re.search(r"\.(pem|key|p12|pfx)$", basename):
        return True
    if "id_rsa" in basename or "id_ed25519" in basename:
        return True
    return False


def collect_strings(value):
    if isinstance(value, str):
        return [value]
    if isinstance(value, dict):
        return [s for v in value.values() for s in collect_strings(v)]
    if isinstance(value, list):
        return [s for v in value for s in collect_strings(v)]
    return []


def block(reason: str):
    print(reason, file=sys.stderr)
    sys.exit(2)


# 1) Read-like tools: block if ANY string argument (file_path, path, glob, ...) is a secret path.
if tool in READ_LIKE_TOOLS:
    for candidate in collect_strings(tool_input):
        if is_secret_path(candidate):
            block(
                f"SECURITY GUARD: '{candidate}' points at a secret file (.env/key/cert). "
                "The agent must not read or modify it. Ask the user to handle it manually; "
                "use .env.example for structure reference."
            )

# 2) Bash: block dangerous commands and ANY reference to a secret file.
if tool == "Bash":
    command = str(tool_input.get("command", ""))
    # Do not let a mention of the safe template mask a real secret-file access.
    scrubbed = re.sub(r"\.env\.example", "", command, flags=re.I)

    destructive_patterns = [
        (r"\brm\s+(-\w*\s+)*-\w*[rf]\w*\s+[/~]", "destructive delete outside the project"),
        (r"\bgit\s+push\b[^\n]*(--force\b(?!-with-lease)|\s-\w*f\b)", "force push"),
        (r"\bcurl\b[^|;&]*\|\s*\w*sh\b", "piping a remote script into a shell"),
        (r"\bchmod\s+-?R?\s*777\b", "world-writable permissions"),
        (
            r"\b(CLIENT_SECRET|SESSION_SECRET|SANDBOX_PASSWORD|CLIENT_ID)\s*=\s*\S",
            "handling a secret value inline",
        ),
    ]
    for pattern, label in destructive_patterns:
        if re.search(pattern, scrubbed, re.I):
            block(
                f"SECURITY GUARD: command blocked ({label}). "
                "If this is genuinely needed, ask the user to run it manually."
            )

    # Any reference to a secret file — read, write, redirect, subshell, any tool.
    if SECRET_PATH_IN_CMD.search(scrubbed):
        block(
            "SECURITY GUARD: command references a secret file (.env/key/cert). "
            "Reading OR writing it (including via >, >>, <, $(<...)) is blocked. "
            "Ask the user to handle it manually; use .env.example for structure."
        )

sys.exit(0)
PY
exit $?
