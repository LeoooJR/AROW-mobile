# Inspect a railway feature on the map

On Android, tap a milestone dot or a railway line to open its details. The map highlights the selected section. If you tapped a milestone, it also highlights the dot and shows its PK and coordinates. The map screen keeps one selection, so the highlight and card always refer to the same feature.

## Marker targets and railway fallback

If several dots lie near your tap, the nearest visible dot whose circular target contains the tap wins. Labels have no target of their own. If no dot qualifies, the map picks the first valid railway section in drawing order. Tapping empty space keeps the current selection. The [hit policy](../src/components/adapters/map/hit-policy.ts) defines the target sizes at each zoom.

Zoom in to reveal more milestone dots. A selected dot stays highlighted from the first milestone zoom level, even when it would normally be hidden. The [display bands](../src/features/railway-reference/milestone-display.ts) define those thresholds.

## Explore from the card

- **Milestone.** Use Previous and Next to browse recorded points, including ones hidden at the current zoom.
- **Railway section.** Use **Premier repère** or **Dernier repère** to centre the map on a section's recorded limits and keep the section card open.
- **Simulation.** **Utiliser ce point** prepares the displayed milestone as a simulation target. You can then [start and stop the simulation](search-to-simulation.md#start-and-stop-the-simulation).

Closing the card or hiding the selected feature's layer clears the selection and any pending target. Selecting another feature replaces it. Map-only mode hides the card until you leave that mode or tap a feature. Browsing during an active simulation keeps the Stop control available.
