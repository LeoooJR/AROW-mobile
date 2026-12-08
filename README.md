<p align="center">
  <img src="assets/images/android-icon.png" width="112" height="112" alt="AROW Mobile icon" />
</p>

# AROW Mobile

AROW Mobile lets you use a recorded railway milestone as an Android device's
location to test railway geolocation workflows. You can also browse the map,
inspect sections and milestones, and choose which layers to display.

AROW stands for **Advanced Railway geOlocation Workflow**. Mobile is the Android
companion to AROW Desktop. Data exchange between the two applications is planned.

## Get started

Follow the [Android setup guide](docs/development.md#get-started) to launch the
app on an emulator and enable mock location. For a first simulation, search for
line `893000`, choose section `1`, and enter **PK 509+000**. Choose **Utiliser ce
point**, then **Démarrer la simulation**. Stop the simulation when you finish.
[Search to simulation](docs/search-to-simulation.md)

## Project guides

- [Map interactions](docs/map-interactivity.md) explains what a tap selects and how to move between recorded points.
- [Railway vocabulary](docs/railway-domain.md) defines lines, sections and PKs. The [database guide](docs/railway-database.md) explains which source points appear in the app.
- [Development](docs/development.md) covers builds, previews and code checks. [Android testing](.maestro/README.md) shows how to run a user journey.
- [Usage scenarios](docs/usage-scenarios.md) records device observations and remaining coverage gaps.
- [Design guide](DESIGN.md) defines the visual conventions. [Architecture decisions](docs/adr/README.md) explain the choices behind the railway reference and map.
