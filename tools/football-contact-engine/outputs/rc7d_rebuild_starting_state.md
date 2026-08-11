# RC-7D Rebuild Starting State

Generated: 2026-07-09T05:06:41Z

## Pre-rebuild backup

- Zip: `rc7d_pre_rebuild_20260709T050641Z.zip` (16 files)

## 514-contact lake status

- `contact_lake_all_contacts.csv` rows: **680**
- Expanded lake (514-row) present on disk: **yes**

> RC-7C audit confirmed the prior ~514-contact expanded lake is **not recoverable**
> from local disk backups. Rebuild proceeds from discovery metadata only.

## Output inventory

| File | Rows | Classification |
|------|-----:|----------------|
| `contact_lake_all_contacts.csv` | 680 | contact-lake |
| `contact_lake_all_opportunities.csv` | 24 | other |
| `contact_lake_all_organizations.csv` | 55 | other |
| `contact_lake_deduped.csv` | 680 | contact-lake |
| `contact_lake_restore_audit.md` | 1 | other |
| `discovered_organizations.csv` | 55 | other |
| `discovery_run_log.csv` | 484 | discovery-metadata |
| `output_counts.json` | 1 | other |
| `output_counts.md` | 1 | other |
| `resolved_manual_review_contacts.csv` | 0 | other |
| `sitemap_contact_candidates.csv` | 659 | discovery-metadata |
| `source_registry_expanded.csv` | 45 | discovery-metadata |
| `starter_pack_contacts.csv` | 55 | starter-pack-sized |
| `starter_pack_opportunities.csv` | 24 | starter-pack-sized |
| `starter_pack_organizations.csv` | 55 | starter-pack-sized |

## Starter-pack-sized files

- `starter_pack_contacts.csv`
- `starter_pack_organizations.csv`
- `starter_pack_opportunities.csv`

## Discovery metadata files

- `sitemap_contact_candidates.csv`
- `discovery_run_log.csv`
- `source_registry_expanded.csv`
