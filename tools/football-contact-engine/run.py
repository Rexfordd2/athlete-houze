#!/usr/bin/env python3
"""Athlete Houze Football Contact Verification Engine CLI."""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

# Allow running as `python run.py` from tool root
sys.path.insert(0, str(Path(__file__).resolve().parent))

from src.athlete_board import build_athlete_target_board, urgent_athlete_pass
from src.athlete_opportunity_map import build_athlete_opportunity_map
from src.config import OUTPUT_CONTACTS, OUTPUT_MANUAL_REVIEW, OUTPUT_ORGS, ensure_dirs
from src.contact_lake import crawl_contact_lake, rank_contact_lake, sync_lake_from_engine
from src.discovery import discover_organizations
from src.exports.google_sheets import export_google_sheets
from src.exports.nil_roster import export_nil_roster
from src.exports.workbook import export_workbook
from src.pipeline import (
    build_seeds,
    crawl_contacts,
    live_run,
    starter_run,
    run_search_enrich,
    write_all_outputs,
    write_verified_starter_pack,
)
from src.registry import build_source_registry, print_source_registry
from src.contact_lake_quality import dedupe_contact_lake
from src.final_manual_review_analysis import analyze_final_manual_review
from src.resolve_manual_review import resolve_manual_review
from src.source_expansion import expand_source_registry
from src.contact_lake_restore import (
    generate_restore_audit,
    restore_contact_lake,
    write_manual_review_blockers,
)
from src.contact_lake_rebuild import rebuild_contact_lake_from_metadata
from src.contact_lake_merge import merge_rebuilt_contact_lake
from src.output_counts import write_output_counts
from src.output_protection import backup_contact_lake, restore_contact_lake_from_backup
from src.organization_hydration import hydrate_organizations_from_contact_lake, write_rc8_starting_state
from src.reverify import reverify_contacts
from src.weekly_package import build_weekly_package


def setup_logging() -> None:
    ensure_dirs()
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(message)s",
        handlers=[
            logging.StreamHandler(),
            logging.FileHandler(Path(__file__).parent / "outputs" / "engine.log", encoding="utf-8"),
        ],
    )


def main(argv: list[str] | None = None) -> int:
    setup_logging()
    parser = argparse.ArgumentParser(
        description="Athlete Houze Football Contact Verification Engine (internal: football-contact-engine)",
    )
    parser.add_argument("--build-program-registry", action="store_true", help="Build complete active football program registry for offered college tiers")
    parser.add_argument("--enrich-program-paths", action="store_true", help="Enrich official institution/athletics/football URLs for registry programs")
    parser.add_argument("--print-source-registry", action="store_true", help="Print source registry")
    parser.add_argument("--build-source-registry", action="store_true", help="Build source registry CSV")
    parser.add_argument("--expand-source-registry", action="store_true", help="Expand source registry with coverage backlog")
    parser.add_argument("--build-seeds", action="store_true", help="Build seed organizations")
    parser.add_argument("--discover-organizations", action="store_true", help="Recursive official-site discovery")
    parser.add_argument("--crawl-contacts", action="store_true", help="Crawl contact pages from input CSV")
    parser.add_argument("--crawl-contact-lake", action="store_true", help="Exhaustive contact lake crawl")
    parser.add_argument("--rank-contact-lake", action="store_true", help="Rank contact lake into athlete-ready subsets")
    parser.add_argument(
        "--hydrate-organizations-from-contact-lake",
        action="store_true",
        help="RC-8: Hydrate organization registry from contact lake",
    )
    parser.add_argument("--write-verified-starter-pack", action="store_true", help="Write verified starter pack")
    parser.add_argument("--force-overwrite", action="store_true", help="Allow starter pack to overwrite expanded contact lake")
    parser.add_argument("--output-counts", action="store_true", help="Print and write row counts for key outputs")
    parser.add_argument("--contact-lake-restore-audit", action="store_true", help="RC-7C: Scan candidates and write restore audit")
    parser.add_argument("--restore-contact-lake", action="store_true", help="RC-7C/7D: Restore contact lake from backup candidate or --backup zip")
    parser.add_argument("--backup-contact-lake", action="store_true", help="RC-7D: Create timestamped contact lake backup zip")
    parser.add_argument("--rebuild-contact-lake", action="store_true", help="RC-7D: Rebuild contact lake from discovery metadata")
    parser.add_argument("--from-discovery-metadata", action="store_true", help="Use discovery metadata as rebuild seeds (with --rebuild-contact-lake)")
    parser.add_argument("--merge-rebuilt-lake", action="store_true", help="RC-7D: Merge rebuild working CSV into contact lake")
    parser.add_argument("--confirm-restore", action="store_true", help="Confirm destructive restore from --backup zip")
    parser.add_argument("--backup", type=Path, help="Backup zip path for --restore-contact-lake")
    parser.add_argument("--batch-size", type=int, default=50, help="Rebuild batch size")
    parser.add_argument("--fresh-rebuild", action="store_true", help="Clear rebuild checkpoints and start from scratch")
    parser.add_argument("--write-manual-review-blockers", action="store_true", help="RC-7C: Write manual review blocker summary")
    parser.add_argument("--reverify-contacts", action="store_true", help="Re-verify contacts against source URLs")
    parser.add_argument("--build-athlete-target-board", action="store_true", help="Build athlete target board from CSV")
    parser.add_argument("--build-athlete-opportunity-map", action="store_true", help="Deep athlete mode — best 25 + additional targets")
    parser.add_argument("--urgent-athlete-pass", action="store_true", help="Urgent athlete mode — quality-first targets")
    parser.add_argument("--search-enrich", action="store_true", help="Search enrichment for manual review rows")
    parser.add_argument("--resolve-manual-review", action="store_true", help="RC-7: Convert manual review targets to contact paths")
    parser.add_argument("--analyze-final-manual-review", action="store_true", help="RC-7B: Analyze remaining manual review targets by reason")
    parser.add_argument("--dedupe-contact-lake", action="store_true", help="RC-7B: Deduplicate and quality-check contact lake")
    parser.add_argument("--build-weekly-package", action="store_true", help="RC-7B: Build weekly athlete workflow package")
    parser.add_argument("--export-nil-roster", action="store_true", help="Export NIL Roster CSVs")
    parser.add_argument("--export-google-sheets", action="store_true", help="Export Google Sheets CSVs")
    parser.add_argument("--export-workbook", action="store_true", help="Export XLSX workbook")
    parser.add_argument("--starter-run", action="store_true", help="Full local starter run")
    parser.add_argument("--live-run", action="store_true", help="Full live coverage pass 1")
    parser.add_argument("--scope", default="all", help="Source scope filter")
    parser.add_argument("--max-sources", type=int, default=10, help="Max sources to process")
    parser.add_argument("--max-targets", type=int, default=25, help="Max targets per athlete (urgent/board modes)")
    parser.add_argument("--depth", type=int, default=2, help="Discovery recursion depth")
    parser.add_argument("--include-fallbacks", action="store_true", help="Include fallback contacts in athlete opportunity map")
    parser.add_argument("--input-csv", type=Path, help="Input CSV path")
    parser.add_argument("--athlete-csv", type=Path, help="Athlete targets CSV for board/urgent modes")
    parser.add_argument("--provider", default="bing", choices=["bing", "serpapi", "tavily", "auto"], help="Search provider")
    parser.add_argument("--max-orgs", type=int, default=500, help="Max organizations for manual review resolution")
    parser.add_argument("--render-js", action="store_true", help="Request JS rendering (logs manual review if unavailable)")
    parser.add_argument("--delay", type=float, default=0, help="Delay between requests in seconds")
    parser.add_argument("--skip-fetch", action="store_true", help="Skip live fetch during reverification (tests/local)")

    args = parser.parse_args(argv)
    log = logging.getLogger("football-contact-engine")

    if args.enrich_program_paths:
        from src.config import (
            OUTPUT_CONTACT_LAKE_ALL_CONTACTS,
            OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS,
            OUTPUT_ENGINE_PROGRAM_UNIVERSE,
            OUTPUT_PROGRAM_REGISTRY_DIR,
            PROGRAM_REGISTRY_DIR,
        )
        from src.csv_io import ORG_FIELDNAMES, read_csv, write_csv
        from src.program_registry.enrichment import enrich_programs
        from src.program_registry.merge import apply_contact_enrichment, program_to_organization
        from src.program_registry.model import PROGRAM_FIELDNAMES, FootballProgram
        from src.program_registry.outputs import write_registry_outputs
        from src.program_registry.eligibility import is_outreach_ready, is_recommendation_eligible
        from src.types import row_to_contact, row_to_org, utc_now_iso

        canonical = PROGRAM_REGISTRY_DIR / "canonical"
        active_path = canonical / "active_football_programs.csv"
        programs = [FootballProgram.from_row(r) for r in read_csv(active_path)]
        before_missing = sum(
            1 for p in programs if not (p.institution_url or p.athletics_url or p.football_program_url)
        )
        enrich_stats = enrich_programs(programs, delay=max(args.delay, 0.2))
        # Re-apply contact lake enrichment without inventing contacts.
        lake_orgs = [row_to_org(r) for r in read_csv(OUTPUT_CONTACT_LAKE_ALL_ORGANIZATIONS)]
        lake_contacts = [row_to_contact(r) for r in read_csv(OUTPUT_CONTACT_LAKE_ALL_CONTACTS)]
        programs = apply_contact_enrichment(programs, lake_orgs, lake_contacts)

        active = [p for p in programs if p.program_status == "active"]
        nonactive = [p for p in programs if p.program_status != "active"]
        eligible = sum(1 for p in active if is_recommendation_eligible(p))
        outreach = sum(1 for p in active if is_outreach_ready(p))
        missing = sum(
            1 for p in active if not (p.institution_url or p.athletics_url or p.football_program_url)
        )
        quality = {
            "generated_at": utc_now_iso(),
            "enrichment_updated": enrich_stats.updated,
            "enrichment_unresolved": enrich_stats.unresolved,
            "football_pages_added": enrich_stats.football_pages_added,
            "recommendation_eligible": eligible,
            "outreach_ready": outreach,
            "missing_official_path": missing,
            "unknown_levels": 0,
            "missing_official_source": sum(1 for p in active if not p.primary_source_url),
            "missing_source_timestamp": sum(1 for p in active if not p.source_last_checked_at),
            "duplicate_active_ids": len(active) - len({p.program_id for p in active}),
            "duplicate_candidates_removed": 0,
            "secondary_only": 0,
            "professional_or_non_football": 0,
            "bad_status_in_active": 0,
            "provisional": 0,
            "reclassifying": 0,
            "future": 0,
            "inactive": 0,
            "unresolved": enrich_stats.unresolved,
            "gaps": (
                [f"missing_official_path={missing}"] if missing else []
            ) + (
                [f"eligible={eligible} active={len(active)}"] if eligible != len(active) else []
            ),
            "failures": (
                [f"missing_official_path={missing}"] if missing else []
            ) + (
                [f"not_all_eligible:{eligible}/{len(active)}"] if eligible != len(active) else []
            ),
        }
        # Preserve prior source metas if present.
        import json
        prev_manifest = canonical / "football_program_import_manifest.json"
        source_metas = []
        if prev_manifest.exists():
            try:
                source_metas = json.loads(prev_manifest.read_text(encoding="utf-8")).get("source_metas") or []
            except Exception:
                source_metas = []

        write_registry_outputs(
            output_dir=canonical,
            active=active,
            nonactive=nonactive,
            source_metas=source_metas,
            duplicate_removals=[],
            quality=quality,
        )
        write_registry_outputs(
            output_dir=OUTPUT_PROGRAM_REGISTRY_DIR,
            active=active,
            nonactive=nonactive,
            source_metas=source_metas,
            duplicate_removals=[],
            quality=quality,
        )
        universe_rows = [program_to_organization(p).to_row() for p in active]
        write_csv(canonical / "engine_program_universe.csv", universe_rows, ORG_FIELDNAMES)
        write_csv(OUTPUT_ENGINE_PROGRAM_UNIVERSE, universe_rows, ORG_FIELDNAMES)
        write_csv(canonical / "active_football_programs.csv", [p.to_row() for p in active], PROGRAM_FIELDNAMES)

        if quality["failures"]:
            log.error("Enrichment incomplete: %s", "; ".join(quality["failures"]))
            return 1
        log.info(
            "Program path enrichment: before_missing=%d updated=%d unresolved=%d eligible=%d/%d outreach=%d football_pages=%d",
            before_missing,
            enrich_stats.updated,
            enrich_stats.unresolved,
            eligible,
            len(active),
            outreach,
            enrich_stats.football_pages_added,
        )
        return 0

    if args.build_program_registry:
        from src.program_registry import build_program_registry
        stats = build_program_registry(delay=max(args.delay, 0.35), fail_on_quality=True)
        log.info(
            "Program registry: active=%d nonactive=%d duplicates_removed=%d",
            stats["active_count"], stats["nonactive_count"], stats["duplicate_candidates_removed"],
        )
        return 0

    if args.print_source_registry:
        print_source_registry()
        return 0

    if args.build_source_registry:
        sources = build_source_registry()
        log.info("Built source registry with %d sources", len(sources))
        return 0

    if args.expand_source_registry:
        stats = expand_source_registry(scope=args.scope)
        log.info("Source registry expanded: %d sources, %d backlog, %d manual review", stats["expanded"], stats["backlog"], stats["manual_review"])
        return 0

    if args.discover_organizations:
        stats = discover_organizations(scope=args.scope, depth=args.depth, delay=args.delay, render_js=args.render_js, max_sources=args.max_sources)
        log.info("Discovery: %d discovered, %d total orgs, %d log entries", stats["discovered"], stats["total_orgs"], stats["log_entries"])
        return 0

    if args.build_seeds:
        result = build_seeds(scope=args.scope, max_sources=args.max_sources, delay=args.delay, render_js=args.render_js)
        write_all_outputs(result.organizations, result.contacts, result.opportunities, result.manual_reviews, result.logs)
        sync_lake_from_engine()
        log.info("Seeds: %d orgs, %d reviews", len(result.organizations), len(result.manual_reviews))
        return 0

    if args.crawl_contact_lake:
        input_csv = args.input_csv or OUTPUT_ORGS
        stats = crawl_contact_lake(input_csv, delay=args.delay, render_js=args.render_js, max_items=args.max_sources or 100)
        log.info("Contact lake crawl: %d new contacts, %d total, %d reviews", stats["new_contacts"], stats["total_contacts"], stats["manual_review"])
        return 0

    if args.rank_contact_lake:
        input_csv = args.input_csv
        stats = rank_contact_lake(input_csv)
        log.info(
            "Ranked contact lake: total=%d athlete_ready=%d stale=%d manual=%d best_paths=%d unique_orgs=%d",
            stats["total"], stats["athlete_ready"], stats["stale"], stats["manual_review"],
            stats["best_paths"], stats.get("unique_org_ids", 0),
        )
        return 0

    if args.hydrate_organizations_from_contact_lake:
        input_csv = args.input_csv or Path(__file__).parent / "outputs" / "contact_lake_all_contacts.csv"
        stats = hydrate_organizations_from_contact_lake(input_csv)
        log.info(
            "Hydrated organizations: contacts=%d unique_orgs=%d hydrated=%d inferred=%d needs_review=%d",
            stats.get("contacts", 0), stats.get("unique_org_ids", 0), stats.get("hydrated_rows", 0),
            stats.get("inferred_added", 0), stats.get("needs_review", 0),
        )
        return 0

    if args.crawl_contacts:
        input_csv = args.input_csv or OUTPUT_ORGS
        result = crawl_contacts(input_csv, delay=args.delay, render_js=args.render_js)
        from src.csv_io import read_csv, write_csv, CONTACT_FIELDNAMES, OPPORTUNITY_FIELDNAMES
        existing_contacts = read_csv(Path(__file__).parent / "outputs" / "football_contacts.csv")
        existing_opps = read_csv(Path(__file__).parent / "outputs" / "football_opportunities.csv")
        all_contacts = existing_contacts + [c.to_row() for c in result.contacts]
        all_opps = existing_opps + [o.to_row() for o in result.opportunities]
        write_csv(Path(__file__).parent / "outputs" / "football_contacts.csv", all_contacts, CONTACT_FIELDNAMES)
        write_csv(Path(__file__).parent / "outputs" / "football_opportunities.csv", all_opps, OPPORTUNITY_FIELDNAMES)
        from src.pipeline import append_logs, append_reviews
        append_logs(result.logs)
        append_reviews(result.manual_reviews)
        sync_lake_from_engine()
        log.info("Crawl: %d contacts, %d opps, %d reviews", len(result.contacts), len(result.opportunities), len(result.manual_reviews))
        return 0

    if args.write_verified_starter_pack:
        result = write_verified_starter_pack(force_overwrite=args.force_overwrite)
        log.info("Starter pack: %d orgs, %d contacts, %d opps", len(result.organizations), len(result.contacts), len(result.opportunities))
        return 0

    if args.output_counts:
        write_output_counts()
        return 0

    if args.contact_lake_restore_audit:
        stats = generate_restore_audit()
        log.info("Restore audit: candidates=%d current_rows=%d starter_sized=%s", stats["candidates"], stats["current_rows"], stats["starter_sized"])
        return 0

    if args.restore_contact_lake:
        if args.backup:
            stats = restore_contact_lake_from_backup(
                args.backup,
                confirm_restore=args.confirm_restore,
            )
        else:
            stats = restore_contact_lake()
            write_manual_review_blockers()
        log.info("Restore contact lake: restored=%s rows=%s", stats.get("restored"), stats.get("rows", stats.get("current_rows")))
        return 0

    if args.backup_contact_lake:
        zip_path = backup_contact_lake()
        log.info("Contact lake backup: %s", zip_path)
        write_rc8_starting_state()
        return 0

    if args.rebuild_contact_lake:
        if not args.from_discovery_metadata:
            log.error("--rebuild-contact-lake requires --from-discovery-metadata")
            return 1
        stats = rebuild_contact_lake_from_metadata(
            batch_size=args.batch_size,
            delay=args.delay,
            render_js=args.render_js,
            skip_fetch=args.skip_fetch,
            resume=not args.fresh_rebuild,
        )
        merge_stats = merge_rebuilt_contact_lake()
        log.info(
            "Rebuild complete: seeds=%d working=%d merged=%d checkpoints=%d",
            stats.get("normalized_seeds", 0),
            stats.get("working_contacts", 0),
            merge_stats.get("deduped", 0),
            stats.get("checkpoint_count", 0),
        )
        return 0

    if args.merge_rebuilt_lake:
        stats = merge_rebuilt_contact_lake()
        log.info("Merge rebuilt lake: deduped=%d removed=%d", stats["deduped"], stats["removed"])
        return 0

    if args.write_manual_review_blockers:
        stats = write_manual_review_blockers()
        log.info("Manual review blockers: unresolved=%d groups=%d", stats["unresolved"], stats["groups"])
        return 0

    if args.reverify_contacts:
        input_csv = args.input_csv or OUTPUT_CONTACTS
        stats = reverify_contacts(
            input_csv,
            delay=max(args.delay, 0.5),
            render_js=args.render_js,
            skip_fetch=args.skip_fetch,
        )
        sync_lake_from_engine()
        log.info(
            "Reverification: total=%d verified=%d stale=%d manual_review=%d",
            stats["total"], stats["verified"], stats["stale"], stats["manual_review"],
        )
        return 0

    if args.build_athlete_opportunity_map:
        athlete_csv = args.athlete_csv or Path(__file__).parent / "data" / "current_athlete_targets_template.csv"
        stats = build_athlete_opportunity_map(
            athlete_csv,
            max_targets=args.max_targets,
            include_fallbacks=args.include_fallbacks,
        )
        log.info("Athlete opportunity map: athletes=%d total=%d best_25=%d additional=%d", stats["athletes"], stats["total_targets"], stats["best_25"], stats["additional"])
        return 0

    if args.build_athlete_target_board:
        athlete_csv = args.athlete_csv or Path(__file__).parent / "data" / "current_athlete_targets_template.csv"
        stats = build_athlete_target_board(athlete_csv, max_targets=args.max_targets)
        log.info("Athlete board: athletes=%d targets=%d", stats["athletes"], stats["targets"])
        return 0

    if args.urgent_athlete_pass:
        athlete_csv = args.athlete_csv or Path(__file__).parent / "data" / "current_athlete_targets_template.csv"
        stats = urgent_athlete_pass(athlete_csv, max_targets=min(args.max_targets, 25))
        log.info("Urgent pass: athletes=%d urgent_targets=%d", stats["athletes"], stats["urgent_targets"])
        return 0

    if args.search_enrich:
        input_csv = args.input_csv or OUTPUT_MANUAL_REVIEW
        result = run_search_enrich(input_csv, provider=args.provider if args.provider != "auto" else "bing")
        log.info("Search enrich: %d reviews", len(result.manual_reviews))
        return 0

    if args.analyze_final_manual_review:
        from src.config import OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS
        input_csv = args.input_csv or OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS
        stats = analyze_final_manual_review(input_csv)
        log.info("Final manual review analysis: targets=%d reason_types=%d", stats["targets"], stats["reason_types"])
        return 0

    if args.dedupe_contact_lake:
        input_csv = args.input_csv
        stats = dedupe_contact_lake(input_csv)
        log.info(
            "Contact lake dedup: starting=%d deduped=%d removed=%d athlete_ready=%d",
            stats["starting"], stats["deduped"], stats["removed"], stats["athlete_ready"],
        )
        return 0

    if args.build_weekly_package:
        stats = build_weekly_package()
        log.info("Weekly package: files=%d summaries=%d", stats["files_copied"], stats["parent_summaries"])
        return 0

    if args.resolve_manual_review:
        from src.config import OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS
        input_csv = args.input_csv or OUTPUT_ATHLETE_MANUAL_REVIEW_TARGETS
        stats = resolve_manual_review(
            input_csv,
            max_orgs=args.max_orgs,
            provider=args.provider,
            delay=args.delay,
            render_js=args.render_js,
        )
        log.info(
            "Manual review resolution: analyzed=%d processed=%d resolved=%d unresolved=%d new_contacts=%d total=%d",
            stats["analyzed"], stats["processed"], stats["resolved"],
            stats["unresolved"], stats["new_contacts"], stats["total_contacts"],
        )
        return 0

    if args.export_nil_roster:
        export_nil_roster()
        log.info("Exported NIL Roster CSVs")
        return 0

    if args.export_google_sheets:
        export_google_sheets()
        log.info("Exported Google Sheets CSVs")
        return 0

    if args.export_workbook:
        result = export_workbook()
        if result.get("success"):
            log.info("Exported workbook: %s (%d tabs)", result["path"], result["tabs"])
        else:
            log.warning("Workbook export failed: %s", result.get("error"))
        return 0

    if args.starter_run:
        result = starter_run()
        sync_lake_from_engine()
        log.info("Starter run complete: %d orgs", len(result.organizations))
        return 0

    if args.live_run:
        result = live_run(scope=args.scope, render_js=args.render_js, delay=args.delay, max_sources=args.max_sources)
        sync_lake_from_engine()
        log.info("Live run (coverage pass 1): %d orgs, %d contacts", len(result.organizations), len(result.contacts))
        return 0

    parser.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
