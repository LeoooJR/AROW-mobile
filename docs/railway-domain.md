# Railway domain vocabulary

A railway line contains ranked sections. Each section can have recorded milestones. To find one milestone, you need three values together: the line code, the section rank and the kilometric position (PK).

## Identify a recorded point

| Term                    | Meaning                                                                                                                           | Example                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Line code               | Six-digit identifier for a named railway. Preserve leading zeroes.                                                                | `893000`                                                              |
| Section ID              | Line code and positive section rank. The rank is local to the line.                                                               | `893000:1`                                                            |
| PK (point kilométrique) | Position in the railway reference system, expressed in metres. A label has kilometre digits, a plus sign and three metric digits. | `509+007` means 509,007 metres                                        |
| Milestone ID            | Section ID and numeric PK.                                                                                                        | `893000:1:509007`                                                     |
| Milestone               | A recorded point with a milestone ID, its matching source label and geographic coordinates.                                       | Looking up the ID returns a milestone only if the point was recorded. |

Keep the written PK for display. Compare and order positions numerically, so `001+100` and `1+100` identify the same position within a section. Use structured IDs for lookups and their serialized `.value` for identity comparisons, GeoJSON IDs and string keys.

## Read a section's limits

**Geometry** describes the railway's mapped shape. GeoJSON holds the vertices. A section with geometry carries its GAIA identifier and railway type. A section can have recorded milestones even when its geometry is absent.

**Recorded range** gives the lowest and highest recorded PKs in that section. **Located bounds** are the corresponding milestones, including their coordinates. An empty section has no recorded limits. With one milestone, both ends refer to that point. Geometry alone cannot supply recorded limits, and a PK inside the range can still be missing.

**Neighbours** are the nearest recorded lower and higher PKs in the same section. A point's one-based place among the records and the section total count actual milestones, so gaps in PK values have no effect on numbering.

## Where the rules belong

AROW-contract owns railway identities, PK input, catalogue search and sorting, and mapping SQLite results to domain objects. Mobile opens the reference database in Expo, applies the contract's French name sort, chooses map zoom bands, and turns lookup outcomes into messages and screen state. See the [functional API in AROW-contract](https://github.com/LeoooJR/AROW-contract/blob/main/docs/reference-data.md#use-the-functional-api).
