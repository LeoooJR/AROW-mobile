<p align="center">
  <img src="assets/images/android-icon.png" width="112" height="112" alt="AROW Mobile icon" />
</p>

# AROW Mobile

AROW Mobile lets you use a recorded railway milestone as an Android device's
location to test railway geolocation workflows. You can also browse the map,
inspect sections and milestones, and choose which layers to display.

AROW stands for **Advanced Railway geOlocation Workflow**. Mobile is the Android
companion to AROW Desktop. Both apps use the AROW-contract railway reference.
Mobile bundles the railway data for offline use. Live exchange with Desktop
is planned.

## Get started

1. [Launch AROW on an Android emulator](docs/development.md#get-started).
2. [Simulate a recorded milestone](docs/search-to-simulation.md) on line
   `893000`. You'll find **PK 509+000**, check its coordinates on the map,
   then start and stop the simulation.

## Project guides

- [Map interactions](docs/map-interactivity.md) explains what a tap selects and how to move between recorded points.
- [Railway reference assets](docs/development.md#railway-reference-assets) explains how Mobile prepares and uses the bundled data.
- [Development](docs/development.md) covers builds, previews and code checks. [Android testing](.maestro/README.md) shows how to run a user journey.
- [Usage scenarios](docs/usage-scenarios.md) records device observations and remaining coverage gaps.
- [Design guide](DESIGN.md) defines the visual conventions. [Architecture decisions](docs/adr/README.md) explain the choices behind Mobile's reference integration and map.
