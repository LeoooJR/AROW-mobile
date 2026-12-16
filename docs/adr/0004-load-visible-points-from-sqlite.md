# ADR-0004: Load visible points from SQLite with progressive display

**Status:** Accepted

**Recorded:** 2026-10-27

## Context

Importing every supported numerical marker expanded the reference substantially.
Loading a national point GeoJSON into the map at startup became an unacceptable
memory and rendering workload, and displaying every point at low zoom obscured
the network. Reducing passive density must not change the meaning of search,
navigation, counters or section bounds.

## Decision

Request points from the contract repository for the current viewport and the
display group chosen by Mobile's zoom policy. Debounce camera changes and
discard stale responses. Render the returned points and retain the selection
across viewport updates. Keep an empty source mounted and treat it as ready.

Keep the line GeoJSON and load markers on demand. The
[display bands](../../src/features/railway-reference/milestone-display.ts)
set the zoom thresholds. Native layers suppress stale dense results during
zoom-out. Labels begin at zoom 13 and remain collision-aware. A selected point
can stay visible from zoom 10, subject to layer visibility. Search and
navigation stay available at every map density, and navigation focuses
destinations at zoom 15.

## Alternatives

Loading all points through GeoJSON duplicates the point dataset and startup
workload. Filtering only in JavaScript still transfers unnecessary rows.
Clustering introduces aggregate features and an expansion interaction rather
than selecting individual recorded points. Restricting navigation to the visible
tier would make counters and adjacent-point actions zoom-dependent.

## Consequences

Startup and viewport work no longer require loading the national point collection.
Viewport density still depends on the area and tier; this decision does not
establish a hard point cap. Low zoom can show no passive points for some sections.
SQL and native filters must stay consistent while asynchronous requests change.

## Evidence and related decisions

- [Viewport hook](../../src/features/use-visible-milestones.ts),
  [display policy](../../src/features/railway-reference/milestone-display.ts) and
  [native layers](../../src/components/adapters/map/milestone-layer.tsx).
- [Runtime display and navigation behavior](../map-interactivity.md).
- [ADR-0007](0007-centralise-native-map-feature-picking.md) separates tap
  targets from visual density.
