# ADR-0008: Consolidate railway-reference ownership and feature entry hooks

**Status:** Accepted

**Recorded:** 2026-10-27

## Context

Railway filtering and milestone input resolution lived in separate feature
modules, while SQLite retrieval and domain mapping lived in `railway-reference`.
Developers had to cross three modules for one search workflow. Feature entry
hooks were also split between implementation directories and `src/hooks/features`,
making it harder to find a hook and its supporting logic together.

## Decision

Keep the Mobile integration in `src/features/railway-reference`, including
the Expo provider, UI-facing search state and resolution messages, viewport
requests, and display policy. Use AROW-contract directly for shared railway
models, search, validation, and queries. Keep component-specific UI workflows
with their callers.

Keep feature entry hooks directly under `src/features/use-*.ts`, beside the
directories holding their supporting logic, with hook tests and platform
variants colocated. Keep component-specific form hooks beside their components
and reusable UI/platform hooks under `src/hooks`. Do not create empty per-hook
directories or extract logic solely to satisfy the layout.

Use direct imports without forwarding wrappers or barrel exports.

## Alternatives

Separate railway and milestone feature modules left very small search-only
folders coupled through contracts to the database feature. Naming the combined
module `railway-search` or `railway-catalogue` was considered; `railway-reference`
also covers neighbours, recorded bounds and viewport retrieval and preserves
existing public names. One folder per hook would add structure without useful
separation for hooks whose logic is already self-contained.

## Consequences

A maintainer can trace a feature entry hook to its Mobile integration in one
directory.

## Evidence and related decisions

- [Search workflow](../search-to-simulation.md),
  [search contracts](../../src/features/railway-reference/search/contracts.ts),
  [entry hook](../../src/features/use-railway-reference.ts).
- [Dependency boundary checks](../../script/ci/architecture/check.ts).
