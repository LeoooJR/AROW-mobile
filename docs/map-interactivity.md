# Inspect a railway feature on the map

On Android, tap a milestone dot or a railway line to open its details. The map highlights the selected section. If you tapped a milestone, it also highlights the dot and shows its PK and coordinates. The map screen keeps one selection, so the highlight and card always refer to the same feature.

## Marker targets and railway fallback

If several dots lie near your tap, the nearest visible dot whose circular target contains the tap wins. Labels have no target of their own. If no dot qualifies, the map picks the first valid railway section in drawing order. Tapping empty space keeps the current selection. The [hit policy](../src/components/adapters/map/hit-policy.ts) defines the target sizes at each zoom.

Zooming in reveals whole kilometres first, then half kilometres, hectometres and finally every recorded point in the viewport. A selected dot stays highlighted from the first milestone zoom level, even when its PK would normally be hidden. The [display bands](../src/features/railway-reference/milestone-display.ts) define those thresholds.

## Explore from the card

- **Milestone.** Previous and next move to the nearest recorded lower or higher PK in the same section, including points hidden at the current zoom. Navigation stops at the section limits.
- **Railway section.** **Premier repère** and **Dernier repère** centre the map on the section's first or last recorded milestone and keep the section card open. A section with no recorded points has neither destination.
- **Simulation.** **Utiliser ce point** prepares the displayed milestone as a simulation target. Starting it takes a separate action. [Start a simulation from a milestone](search-to-simulation.md).

Closing the card or hiding the selected feature's layer clears the selection and any pending target. Selecting another feature replaces it. Map-only mode hides the card until you leave that mode or tap a feature. Browsing during an active simulation keeps the Stop control available.

The [native picker](../src/components/adapters/map/feature-picker.ts) identifies the tapped feature. The [screen selection logic](../src/features/use-map-selection.ts) controls which feature the map and card display.
