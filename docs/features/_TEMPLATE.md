# Feature: <Feature Name>

- **Status:** <Done (Phase X) | In progress>
- **Routes / screens:** `<route>`
- **Memory:** `.claude/memory/<feature>.md`

## Overview

<What the feature does and why.>

## User flow

1. <step>
2. <step>

## Architecture

- **BFF endpoints:** `<method> /api/...` — <purpose>
- **Upstream 101 Digital APIs:** `<method> <service>/...` — <purpose>
- **Data flow:** browser → `/api/...` → upstream; tokens stay server-side.

## Validation & errors

- **Client:** <rules>
- **Server:** <rules>
- **Error codes used:** `<CODE>` (see `src/constants/message-constants.ts`)

## Security notes

- <session/token/input handling specific to this feature>

## How to test

- **Unit:** `<files>`
- **E2E / manual:** <steps>
