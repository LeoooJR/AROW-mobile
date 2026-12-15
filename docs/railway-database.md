# Railway reference database

AROW Mobile bundles two railway assets. SQLite supplies the sections and recorded milestones used by search, navigation and map dots. The line GeoJSON supplies the shapes drawn on the map. A section can have a shape without any milestones, or milestones without a shape.

## Import policy and audit trail

Run `npm run database:setup` from the repository root to regenerate the assets from the pinned sources. Every marker type is eligible. The importer accepts numerical PK labels with kilometre digits and exactly three metric digits after `+`.

**The first CSV occurrence wins.** Within one line and section, `001+100` and `1+100` identify the same numeric position. The importer keeps the first row's label and coordinates, so changing source order can change the point shown on the map. It computes section totals, ordering and endpoints from the retained rows.

Generation checks the SQLite points against the accepted records before publishing the assets together. For source hashes, skipped PKs and both rows of each duplicate, inspect the generated `src/statics/railway_reference.import-report.json`. In the documented pinned snapshot, 372,823 source rows yielded 371,734 points after 181 unsupported PKs and 908 duplicate rows were removed.

## Updating the bundled database

The app imports a device copy whose filename includes the schema version and data revision, then reuses that copy on later launches. When the dataset changes under the same schema, increment the data revision and regenerate the assets. The [database version module in AROW-contract](https://github.com/LeoooJR/AROW-contract/blob/main/src/reference/database-version.ts) owns both values.

If you regenerate an unreleased schema with the same device filename, stop the development app and replace only its previously imported reference database. See the [development guide](development.md) for asset setup and build prerequisites.

The [vendored package](../vendor/README.md) pins the code used for both preparation and application lookups.
