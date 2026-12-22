# iframe-app

A TypeScript monorepo for developing and testing iframe-based applications.

## Scope

This repository provides workspace structure for sample applications, a test device, and a protocol package. Protocol behavior and specifications are intentionally not defined here; the `spec/` directory is reserved for a separately authored specification.

## Requirements

- Bun
- TypeScript (installed through the workspace)

## Commands

- `bun install` — install workspace dependencies and update the lockfile.
- `bun test` — run tests with Bun's test runner.
- `bun run typecheck` — check TypeScript sources.

Workspace packages live under `apps/*` and `packages/*`.
