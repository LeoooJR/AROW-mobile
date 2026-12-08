# Railway reference database

AROW Mobile bundles two railway assets. SQLite supplies the sections and recorded milestones used by search, navigation and map dots. The line GeoJSON supplies the shapes drawn on the map. A section can have a shape without any milestones, or milestones without a shape.

## Import policy and audit trail

Run `npm run database:setup` from the repository root to regenerate the assets from the pinned sources. Every marker type is eligible. The importer accepts numerical PK labels with kilometre digits and exactly three metric digits after `+`.

**The first CSV occurrence wins.** Within one line and section, `001+100` and `1+100` identify the same numeric position. The importer keeps the first row's label and coordinates, so changing source order can change the point shown on the map. It computes section totals, ordering and endpoints from the retained rows.

Generation checks the SQLite points against the accepted records before publishing the assets together. For source hashes, skipped PKs and both rows of each duplicate, inspect the generated `src/statics/railway_reference.import-report.json`. In the documented pinned snapshot, 372,823 source rows yielded 371,734 points after 181 unsupported PKs and 908 duplicate rows were removed.

## How sections and points fit together

Each row in `railway_sections` identifies a section by line code and rank. Each row in `kilometric_points` belongs to one section and adds a position in metres to that key. The section references its first and last recorded points. Their labels and coordinates live on the points themselves.

The database stores each section's count and each point's place in numeric PK order. Search and navigation can therefore use the full recorded sequence even where the map shows only a few dots. See the [railway vocabulary](railway-domain.md) for what the limits mean and the [schema](../shared/railway-reference/schema.ts) for columns, keys and constraints.

## Point visibility classes and geographic index

Each point has a visibility class derived from its numeric PK. SQLite uses an index on class, longitude and latitude to retrieve the eligible points in the visible area. The [map display rules](../src/features/railway-reference/milestone-display.ts) decide which classes appear at each zoom.

<details>
<summary>Historical desktop measurements cited by the architecture decisions</summary>

On the dense zoom-10 viewport, median lookup took 31.37 ms without the index, 2.52 ms with the narrow index and 0.81 ms with a covering index. The narrow and covering databases measured 29.48 and 33.34 MiB respectively. [Geographic index decision](adr/0005-store-visibility-classes-with-a-narrow-index.md)

Storing endpoint references reduced catalogue loading from 65.38 to 5.27 ms on desktop. The comparison used Node 24.18.0, SQLite 3.53.1, a 2 MiB cache and 30 alternating rounds with complete row materialization. [Recorded endpoint decision](adr/0006-reference-recorded-section-endpoints.md)

</details>

## Updating the bundled database

The app imports a device copy whose filename includes the schema version and data revision, then reuses that copy on later launches. When the dataset changes under the same schema, increment the data revision and regenerate the assets. The [database version module](../shared/railway-reference/database-version.ts) owns both values.

If you regenerate an unreleased schema with the same device filename, stop the development app and replace only its previously imported reference database. See the [development guide](development.md) for asset setup and build prerequisites.
