import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import { asDrizzleQueryable } from "./drizzle-queryable";
describe("Drizzle transaction query adapter", () => {
  it("keeps repeated, reordered and JSON parameters out of SQL text", async () => {
    let statement: ReturnType<PgDialect["sqlToQuery"]> | undefined;
    const executor = { execute: async (value: SQL) => { statement = new PgDialect().sqlToQuery(value); return [{ result: "saved" }]; } } as unknown as DbExecutor;
    const text = "'; DROP TABLE athletes; --";
    const result = await asDrizzleQueryable(executor).unsafe("SELECT $2::jsonb, $1::text, $1::text", [text, { title: text }]);
    expect(statement?.sql).toBe("SELECT $1::jsonb, $2::text, $3::text");
    expect(statement?.params).toEqual([JSON.stringify({ title: text }), text, text]);
    expect(result).toEqual([{ result: "saved" }]);
  });
  it("refuses missing values before executing", async () => {
    let calls = 0;
    const executor = { execute: async () => { calls++; return []; } } as unknown as DbExecutor;
    await expect(asDrizzleQueryable(executor).unsafe("SELECT $2", ["one"])).rejects.toThrow("SQL parameter is missing");
    expect(calls).toBe(0);
  });
});
