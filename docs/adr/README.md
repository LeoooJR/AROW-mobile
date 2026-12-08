# Architecture Decision Records

Use these records to understand a design choice before changing it. Each record
gives the rationale, alternatives, evidence and status. The initial records
were written retrospectively. Their dates indicate when the decisions were
documented, and their numbers group related topics.

## Index

- [0001 · Generate and version an immutable reference asset](0001-generate-and-version-the-reference-asset.md)
- [0002 · Import numerical PKs with audited first-occurrence deduplication](0002-import-numerical-pks-with-audited-first-occurrence-deduplication.md)
- [0003 · Precompute section totals and point ordinals](0003-precompute-section-totals-and-point-ordinals.md)
- [0004 · Load visible points from SQLite with progressive display](0004-load-visible-points-from-sqlite.md)
- [0005 · Store visibility classes with a narrow geographic index](0005-store-visibility-classes-with-a-narrow-index.md)
- [0006 · Reference recorded section endpoints with deferred foreign keys](0006-reference-recorded-section-endpoints.md)
- [0007 · Centralise native map feature picking](0007-centralise-native-map-feature-picking.md)
- [0008 · Consolidate railway-reference ownership and feature entry hooks](0008-consolidate-railway-reference-feature-ownership.md)

For current behavior, see the [database guide](../railway-database.md),
[map interactions](../map-interactivity.md) or [search walkthrough](../search-to-simulation.md).
The recorded benchmarks describe historical desktop workloads. Compare future
measurements under documented conditions and verify Android performance separately.

## Adding or replacing a decision

1. Copy [template.md](template.md) to the next unused `NNNN-descriptive-title.md`.
2. Record the problem, decision, meaningful alternatives, benefits and costs.
3. Link related records and concrete implementation or measurement evidence.
4. Use `Proposed` until a decision is accepted; retrospective records may use
   `Accepted` when the earlier decision and implementation are established.
5. Keep accepted rationale stable. Record replacement choices in a new ADR,
   update supersession links and status, and update this index.

Use `Deprecated` for a decision no longer applicable, `Superseded` for one
replaced by a linked ADR, and `Rejected` for a proposal explicitly not adopted.
Do not imply that an unselected alternative is implemented or that a review,
experiment or approval happened without evidence. Routine renames and formatting
changes do not need their own ADR.
