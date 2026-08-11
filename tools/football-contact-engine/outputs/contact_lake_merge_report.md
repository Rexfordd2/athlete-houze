# Contact Lake Merge Report (RC-7D)

Generated: 2026-07-09T05:06:45Z

## Source inputs

- **starter_pack**: 55 rows
- **rebuild_working**: 2 rows
- **existing_lake**: 680 rows

## Merge results

- Combined rows (pre-dedupe): **737**
- Deduped rows: **682**
- Duplicates removed: **55**
- Athlete-ready (quality audit): **725**

## Deduplication policy

- Distinct roles at the same organization are preserved.
- Exact duplicate paths/emails are removed.

## Output files

- `contact_lake_all_contacts.csv`
- `contact_lake_deduped.csv`
- `contact_lake_duplicates_removed.csv`
