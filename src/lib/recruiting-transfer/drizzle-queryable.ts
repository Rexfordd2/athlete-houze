import { sql, type SQL } from "drizzle-orm";
import type { DbExecutor } from "@/db/client";
import type { Queryable } from "./nil-receiver";

/** Adapt controlled positional SQL to Drizzle's public transaction API.
 * Values remain parameters. Never substitute values into SQL text.
 */
export function asDrizzleQueryable(executor: DbExecutor): Queryable {
  return {
    async unsafe<T extends Record<string, unknown>>(query: string, parameters: unknown[] = []): Promise<T[]> {
      const chunks: SQL[] = [];
      let offset = 0;
      for (const match of query.matchAll(/\$(\d+)/g)) {
        chunks.push(sql.raw(query.slice(offset, match.index)));
        const index = Number(match[1]) - 1;
        if (index < 0 || index >= parameters.length) throw new Error("SQL parameter is missing");
        const value = parameters[index];
        const encoded = value && typeof value === "object" && !(value instanceof Date) ? JSON.stringify(value) : value;
        chunks.push(sql`${encoded}`);
        offset = match.index! + match[0].length;
      }
      chunks.push(sql.raw(query.slice(offset)));
      const rows = await executor.execute(sql.join(chunks, sql.raw("")));
      return Array.from(rows) as T[];
    },
  };
}
