import { sql } from "drizzle-orm";
import type { DbClient } from "@/db/client";
import { sourceIdentityRank } from "./source-precedence";

/**
 * Repair for institutions that hold more than one program for the same sport,
 * gender and designation because two imports named the school differently.
 * The program with the strongest source identity survives; its blank fields
 * are filled from the duplicate, and the duplicate's seasons, source facts,
 * source mappings and exceptions move to it before the duplicate is removed.
 * Groups where one provider lists two different keys are reported, not merged.
 */

type ProgramRow = {
  id: string;
  institution_id: string;
  sport: string;
  gender_category: string;
  designation: string;
  source_provider: string | null;
  source_program_key: string | null;
  created_at: Date;
};

export type DuplicateProgramGroup = {
  institutionId: string;
  sport: string;
  genderCategory: string;
  designation: string;
  survivorId: string;
  duplicateIds: string[];
};

export type DuplicateProgramReport = {
  merge: DuplicateProgramGroup[];
  skipped: Array<{ institutionId: string; sport: string; reason: "conflicting_source_keys" }>;
};

function rows<T>(result: unknown): T[] {
  return (Array.isArray(result) ? result : ((result as { rows?: T[] }).rows ?? [])) as T[];
}

function survivorFirst(a: ProgramRow, b: ProgramRow): number {
  const rank = (row: ProgramRow) =>
    row.source_provider && row.source_program_key ? sourceIdentityRank(row.source_provider) + 1 : 0;
  return rank(b) - rank(a) || a.created_at.getTime() - b.created_at.getTime();
}

export async function planDuplicateProgramMerge(db: DbClient): Promise<DuplicateProgramReport> {
  const programs = rows<ProgramRow>(
    await db.execute(sql`
      select p.id, p.institution_id, p.sport, p.gender_category, p.designation,
             p.source_provider, p.source_program_key, p.created_at
      from college_universe_athletic_programs p
      join (
        select institution_id, sport, gender_category, designation
        from college_universe_athletic_programs
        group by 1, 2, 3, 4
        having count(*) > 1
      ) d using (institution_id, sport, gender_category, designation)
      order by p.institution_id, p.sport, p.gender_category, p.designation
    `),
  ).map((row) => ({ ...row, created_at: new Date(row.created_at) }));

  const groups = new Map<string, ProgramRow[]>();
  for (const row of programs) {
    const key = [row.institution_id, row.sport, row.gender_category, row.designation].join("|");
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }

  const report: DuplicateProgramReport = { merge: [], skipped: [] };
  for (const group of groups.values()) {
    const keysByProvider = new Map<string, Set<string>>();
    for (const row of group) {
      if (!row.source_provider || !row.source_program_key) continue;
      const keys = keysByProvider.get(row.source_provider) ?? new Set<string>();
      keys.add(row.source_program_key);
      keysByProvider.set(row.source_provider, keys);
    }
    const first = group[0]!;
    if ([...keysByProvider.values()].some((keys) => keys.size > 1)) {
      report.skipped.push({
        institutionId: first.institution_id,
        sport: first.sport,
        reason: "conflicting_source_keys",
      });
      continue;
    }
    const [survivor, ...duplicates] = [...group].sort(survivorFirst);
    report.merge.push({
      institutionId: first.institution_id,
      sport: first.sport,
      genderCategory: first.gender_category,
      designation: first.designation,
      survivorId: survivor!.id,
      duplicateIds: duplicates.map((row) => row.id),
    });
  }
  return report;
}

const FILLABLE_COLUMNS = [
  "division",
  "subdivision",
  "conference",
  "announced_start_season",
  "last_competition_season",
  "official_athletics_url",
  "sport_page_url",
  "staff_page_url",
  "roster_page_url",
  "schedule_page_url",
  "recruiting_questionnaire_url",
  "last_verified_at",
] as const;

export async function applyDuplicateProgramMerge(
  db: DbClient,
  report: DuplicateProgramReport,
): Promise<{ merged: number; removed: number }> {
  let removed = 0;
  for (const group of report.merge) {
    await db.transaction(async (tx) => {
      for (const duplicateId of group.duplicateIds) {
        const fill = sql.join(
          FILLABLE_COLUMNS.map(
            (column) =>
              sql`${sql.identifier(column)} = coalesce(s.${sql.identifier(column)}, d.${sql.identifier(column)})`,
          ),
          sql`, `,
        );
        await tx.execute(sql`
          update college_universe_athletic_programs s set ${fill},
            source_provider = coalesce(s.source_provider, d.source_provider),
            source_program_key = coalesce(s.source_program_key, d.source_program_key),
            updated_at = now()
          from college_universe_athletic_programs d
          where s.id = ${group.survivorId}::uuid and d.id = ${duplicateId}::uuid
        `);
        await tx.execute(sql`
          delete from college_universe_program_seasons ds
          where ds.program_id = ${duplicateId}::uuid
            and exists (
              select 1 from college_universe_program_seasons ss
              where ss.program_id = ${group.survivorId}::uuid and ss.season = ds.season
            )
        `);
        for (const [table, column] of [
          ["college_universe_program_seasons", "program_id"],
          ["college_universe_source_facts", "program_id"],
          ["college_universe_reconciliation_exceptions", "program_id"],
          ["college_universe_athletic_program_sources", "athletic_program_id"],
        ] as const) {
          await tx.execute(sql`
            update ${sql.identifier(table)} set ${sql.identifier(column)} = ${group.survivorId}::uuid
            where ${sql.identifier(column)} = ${duplicateId}::uuid
          `);
        }
        await tx.execute(sql`
          delete from college_universe_athletic_programs where id = ${duplicateId}::uuid
        `);
        removed += 1;
      }
    });
  }
  return { merged: report.merge.length, removed };
}
