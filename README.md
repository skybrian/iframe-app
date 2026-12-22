# iframe-app

A small protocol for discovering and controlling web apps embedded in iframes.
Start with the [v1 specification](spec/protocol.md) (draft for review).

## Scope

Hosts and apps can implement the protocol independently, without a shared
framework. The workspaces are reserved for validation schemas, sample apps
for testing hosts, and a test device for exercising apps. None are required
to implement the specification.

## Requirements

- Bun
- TypeScript (installed through the workspace)

## Commands

- `bun install` — install workspace dependencies and update the lockfile.
- `bun test` — run tests with Bun's test runner.
- `bun run typecheck` — check TypeScript sources.

Workspace packages live under `apps/*` and `packages/*`.
