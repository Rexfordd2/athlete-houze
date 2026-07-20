# Football Program Registry

Complete active varsity football program coverage for every college tier offered in Athlete Houze intake.

## Offered tiers (frozen)

| UI label | Canonical level | Governing body |
|----------|-----------------|----------------|
| Division I (FBS) | `college_fbs` | NCAA |
| Division I (FCS) | `college_fcs` | NCAA |
| Division II | `college_d2` | NCAA |
| Division III | `college_d3` | NCAA |
| NAIA | `naia` | NAIA |
| Junior college | `juco` | NJCAA |
| California community college | `cccaa` | CCCAA / 3C2A |

Flag, semi-pro, and international intake options are intentionally **not** part of this varsity program registry.

## Concepts

- **Program registry** — every active program exists even without a verified coach contact.
- **Contact lake** — enriches matching programs; never determines whether a program exists.
- **Contact readiness** — honest labels such as `verified_athletics_page` or `needs_contact_enrichment`.

## Build

```bash
cd tools/football-contact-engine
python run.py --build-program-registry
```

Writes:

- `outputs/program_registry/` (local working copy; gitignored with other outputs)
- `data/program_registry/canonical/` (committed source of truth for the engine)

## Engine load order

`load_engine_data()` prefers `outputs/program_registry/engine_program_universe.csv`, then falls back to `data/program_registry/canonical/`.
