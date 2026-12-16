# ADR-0001: Import a versioned railway database on device

**Status:** Accepted

**Recorded:** 2026-10-27

## Context

Schema and dataset changes must reach existing installations without clearing
unrelated app data. AROW-contract now builds and versions the reference assets.
Mobile still needs to decide when to import a new device copy.

## Decision

Keep the bundled database filename stable. The
[Expo SQLite provider](../../src/features/railway-reference/provider.tsx) uses
the device filename supplied by the contract, which includes the schema and
data versions. Subsequent launches reuse the imported copy. A new filename
lets Expo import a replacement alongside the old file.

## Alternatives

- A fixed device filename can silently reuse an obsolete imported asset.
- Overwriting on every launch adds startup I/O.
- Runtime migrations add lifecycle work to an asset generated before delivery.

## Consequences

Versioned imports can leave old files on a device and temporarily increase disk
use during an update. For a development rebuild that reuses the device
filename, follow the [asset setup guide](../development.md#railway-reference-assets).
