# Start a simulation from railway search

On the Android map, open **Rechercher un point** to find a recorded milestone. Search gives you a point to inspect before you decide whether to use its coordinates for simulation.

1. **Choose a line and section.** Type the beginning of a line code or at least two letters of its name. For example, search for `893000` and choose section `1`. If a line has only one section, the form selects it for you.
2. **Enter the PK.** Type the kilometre and three-digit metric part, or paste a complete label such as `509+000`. The app checks the section's recorded range, then looks up the exact point in SQLite. **Utiliser ce point** becomes available only when the lookup finds that milestone. A section can have gaps between its first and last PK.
3. **Choose Utiliser ce point.** The sheet closes, the milestone layer becomes visible and the map focuses on the point. Its card opens and the point becomes the simulation target. You can also prepare a milestone directly from its [map card](map-interactivity.md).
4. **Choose Démarrer la simulation.** Android checks that AROW is the selected mock-location app, location services are enabled and coarse or fine location permission is granted. If ready, it applies the selected milestone's coordinates. The app reports `running` only after Android confirms the first mock location fix.

For stopping, retrying or recovering a simulation, see the [simulation lifecycle](../src/features/simulation/README.md).

## Where to look in code

The [point-search sheet](../src/components/composites/map-toolbar/point-search-sheet/) owns the form. The [railway reference feature](../src/features/railway-reference/) finds the recorded milestone. [Map selection](../src/features/use-map-selection.ts) keeps it as the target, and the [simulation controller](../src/features/simulation/simulation-controller.ts) starts from that milestone's coordinates without repeating the search.
