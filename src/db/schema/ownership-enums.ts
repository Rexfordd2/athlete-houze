import { pgEnum } from "drizzle-orm/pg-core";

/**
 * Account status enum lives in a tiny module so `core.ts` can reference it
 * without a circular import through the full ownership schema.
 */
export const accountStatuses = ["active", "disabled"] as const;
export const accountStatusEnum = pgEnum("account_status", accountStatuses);

export type AccountStatus = (typeof accountStatuses)[number];
