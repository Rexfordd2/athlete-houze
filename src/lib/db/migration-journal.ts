import journal from "@/db/migrations/meta/_journal.json";

export interface MigrationJournalEntry {
  idx: number;
  tag: string;
}

function journalEntries(): MigrationJournalEntry[] {
  const entries = journal.entries;
  if (!Array.isArray(entries) || entries.length === 0) {
    throw new Error("Drizzle migration journal has no entries");
  }
  return entries.map((entry) => ({
    idx: entry.idx,
    tag: entry.tag,
  }));
}

/** Tags from the canonical drizzle journal, in apply order. */
export function getMigrationJournalTags(): string[] {
  return journalEntries().map((entry) => entry.tag);
}

/** Latest tag the application schema expects. Not a production-applied claim. */
export function getExpectedMigrationHead(): string {
  const entries = journalEntries();
  return entries[entries.length - 1]!.tag;
}

export function journalIncludesTag(tag: string): boolean {
  return getMigrationJournalTags().includes(tag);
}
