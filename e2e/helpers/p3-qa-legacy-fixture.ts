/**
 * The one precondition the app can no longer create: a FitMap research save
 * from before athlete scoping, with a null athlete id. Journeys use it to
 * prove legacy rows are never shown to, reassigned to, or blocking for the
 * active athlete. It writes only that row, only to a local database or the
 * verified P3 QA branch, and only for a user who already exists.
 */
import postgres from "postgres";
import { p3QaDatabaseFailure } from "./p3-qa-db";
import { loadTestingEnv } from "./authenticated-acceptance";

export async function plantLegacyResearchSave(input: {
  userId: string;
  institutionPublicKey: string;
  listKind: "research" | "shortlist";
}): Promise<void> {
  loadTestingEnv();
  const url = process.env.DATABASE_URL;
  const failure = p3QaDatabaseFailure(url);
  if (failure) throw new Error(`Legacy fixture refused: ${failure}.`);
  const sql = postgres(url!.trim(), { max: 1, idle_timeout: 5 });
  try {
    const rows = await sql`
      insert into college_universe_research_saves (owner_subject, athlete_id, institution_public_key, list_kind)
      select u.clerk_subject, null, ${input.institutionPublicKey}, ${input.listKind}
      from users u
      where u.id = ${input.userId} and u.clerk_subject is not null
      on conflict do nothing
      returning id
    `;
    const present = await sql`
      select 1 from college_universe_research_saves s join users u on u.clerk_subject = s.owner_subject
      where u.id = ${input.userId} and s.athlete_id is null
        and s.institution_public_key = ${input.institutionPublicKey} and s.list_kind = ${input.listKind}
    `;
    if (rows.length + present.length === 0) throw new Error("Legacy fixture was not stored.");
  } finally {
    await sql.end({ timeout: 5 });
  }
}
