import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { athletes } from "./core";
import { recruitingBoardSessions } from "./recruiting-board";

export const recruitingPositionOpportunityEvidence = pgTable(
  "recruiting_position_opportunity_evidence",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    recruitingSessionId: uuid("recruiting_session_id").references(
      () => recruitingBoardSessions.id,
      { onDelete: "cascade" },
    ),
    organizationId: text("organization_id").notNull(),
    organizationName: text("organization_name").notNull().default(""),
    evidenceKind: text("evidence_kind").notNull(),
    detail: text("detail").notNull().default(""),
    sourceTitle: text("source_title"),
    sourceUrl: text("source_url"),
    verified: boolean("verified").notNull().default(false),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "recruiting_position_opportunity_owner_chk",
      sql`${table.athleteId} IS NOT NULL OR ${table.recruitingSessionId} IS NOT NULL`,
    ),
    index("recruiting_position_opportunity_owner_idx").on(table.athleteId, table.organizationId),
    index("recruiting_position_opportunity_session_idx").on(
      table.recruitingSessionId,
      table.organizationId,
    ),
  ],
);

export const recruitingMomentumEvents = pgTable(
  "recruiting_momentum_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    athleteId: uuid("athlete_id").references(() => athletes.id, { onDelete: "cascade" }),
    recruitingSessionId: uuid("recruiting_session_id").references(
      () => recruitingBoardSessions.id,
      { onDelete: "cascade" },
    ),
    organizationId: text("organization_id").notNull(),
    organizationName: text("organization_name").notNull().default(""),
    eventType: text("event_type").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).defaultNow().notNull(),
    detail: text("detail").notNull().default(""),
    sourceTitle: text("source_title"),
    sourceUrl: text("source_url"),
    verified: boolean("verified").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      "recruiting_momentum_events_owner_chk",
      sql`${table.athleteId} IS NOT NULL OR ${table.recruitingSessionId} IS NOT NULL`,
    ),
    index("recruiting_momentum_events_owner_idx").on(table.athleteId, table.organizationId),
    index("recruiting_momentum_events_session_idx").on(
      table.recruitingSessionId,
      table.organizationId,
    ),
  ],
);
