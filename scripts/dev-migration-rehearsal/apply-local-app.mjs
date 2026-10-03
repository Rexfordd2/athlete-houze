/**
 * Apply the reviewed full-schema reconstruction to a fresh loopback database
 * named athlete_houze_transfer_dev. Historical SQL is not edited. No Drizzle
 * migration journal is written. Refuses inherited hosted connection variables.
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import {
  apply0003WithDefaultAdapter,
  assertDevelopmentEnvironment,
  readPinnedMigrations,
} from "./rehearse.mjs";
import {
  LOCAL_APP_CONTAINER,
  LOCAL_APP_DATABASE,
  LOCAL_APP_PORT,
  assertLocalAppAdminUrl,
} from "./local-app-target.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const secretFile = path.join(here, ".env");
const evidenceDir = path.join(root, "docs/recruiting-transfer/evidence/local-app-schema-20261002");

function redact(text, secret) {
  return secret ? String(text).split(secret).join("[redacted]") : String(text);
}

function run(command, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("close", (code) => {
      if (code === 0) resolve(stdout.trim());
      else reject(new Error(stderr.trim() || stdout.trim() || `${command} exited ${code}`));
    });
  });
}

async function readSecretFile() {
  try {
    const text = await readFile(secretFile, "utf8");
    const values = {};
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      values[trimmed.slice(0, eq)] = trimmed.slice(eq + 1);
    }
    return values;
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

async function ensureSecrets() {
  const current = await readSecretFile();
  const password = current.LOCAL_APP_PASSWORD || randomBytes(24).toString("hex");
  const hmac = current.TRANSFER_HMAC || randomBytes(32).toString("hex");
  if (!current.LOCAL_APP_PASSWORD || !current.TRANSFER_HMAC) {
    await writeFile(
      secretFile,
      `LOCAL_APP_PASSWORD=${password}\nTRANSFER_HMAC=${hmac}\n`,
      { encoding: "utf8", mode: 0o600 },
    );
  }
  return { password, hmac };
}

function pgDb(sql) {
  return {
    async query(text, params = []) {
      const rows = await sql.unsafe(text, params);
      return { rows: Array.from(rows) };
    },
    async exec(text) {
      await sql.unsafe(text);
    },
    async transaction(fn) {
      return sql.begin(async (tx) => fn(pgDb(tx)));
    },
  };
}

async function ensureContainer(password) {
  const existing = await run("docker", [
    "ps",
    "-a",
    "--filter",
    `name=^${LOCAL_APP_CONTAINER}$`,
    "--format",
    "{{.Names}}|{{.Image}}|{{.Status}}",
  ]).catch(() => "");
  const env = { ...process.env, POSTGRES_PASSWORD: password };
  if (!existing.includes(LOCAL_APP_CONTAINER)) {
    await run(
      "docker",
      [
        "run",
        "-d",
        "--name",
        LOCAL_APP_CONTAINER,
        "-p",
        `127.0.0.1:${LOCAL_APP_PORT}:5432`,
        "-e",
        "POSTGRES_PASSWORD",
        "-e",
        `POSTGRES_DB=${LOCAL_APP_DATABASE}`,
        "postgres:16",
      ],
      env,
    );
  } else {
    await run("docker", ["start", LOCAL_APP_CONTAINER]);
  }
  for (let attempt = 0; attempt < 30; attempt += 1) {
    try {
      await run("docker", [
        "exec",
        LOCAL_APP_CONTAINER,
        "pg_isready",
        "-U",
        "postgres",
        "-d",
        LOCAL_APP_DATABASE,
      ]);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error("Local application database did not become ready");
}

async function schemaState(db) {
  const column = (
    await db.query(
      `SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'clerk_subject'`,
    )
  ).rows.length;
  const outbox = (await db.query(`SELECT to_regclass('public.recruiting_transfer_outbox') AS name`)).rows[0].name;
  const journal = (await db.query(`SELECT to_regclass('drizzle.__drizzle_migrations') AS name`)).rows[0].name;
  return { clerkSubject: column === 1, outbox: Boolean(outbox), journal: Boolean(journal) };
}

async function applyChain(db, files) {
  for (const migration of files.slice(0, 3)) {
    await db.transaction((tx) => tx.exec(migration.sql));
  }
  await db.transaction((tx) => tx.exec(files[3].sql)).then(
    () => {
      throw new Error("Unmodified 0003 unexpectedly succeeded");
    },
    (error) => {
      if (!(error.code === "42804" || /default.*cast|cannot be cast/i.test(error.message))) throw error;
    },
  );
  await apply0003WithDefaultAdapter(db, files[3]);
  for (const migration of files.slice(4)) {
    try {
      await db.transaction((tx) => tx.exec(migration.sql));
    } catch (error) {
      throw new Error(`Unchanged migration ${migration.file} failed: ${error.message}`, { cause: error });
    }
  }
}

async function writeAppEnv(url, hmac) {
  const envPath = path.join(root, ".env.local");
  let text = "";
  try {
    text = await readFile(envPath, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const assignments = {
    DATABASE_URL: url,
    APP_ENV: "local",
    AH_RECRUITING_TRANSFER_MODE: "development",
    NIL_ROSTER_RECRUITING_TRANSFER_URL:
      "http://127.0.0.1:5173/api/integrations/athlete-houze/recruiting-events",
    APP_REPORT_HMAC_SECRET_NIL_ROSTER: hmac,
  };
  const lines = text.split(/\r?\n/).filter((line) => {
    const key = line.split("=")[0];
    return !Object.hasOwn(assignments, key);
  });
  for (const [key, value] of Object.entries(assignments)) lines.push(`${key}=${value}`);
  await writeFile(envPath, `${lines.filter((line) => line.trim()).join("\n")}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

async function main() {
  assertDevelopmentEnvironment({
    ...process.env,
    DATABASE_URL: undefined,
    POSTGRES_URL: undefined,
    POSTGRES_URL_NON_POOLING: undefined,
    SUPABASE_DB_URL: undefined,
    DIRECT_URL: undefined,
    RECRUITING_NATIVE_ADMIN_URL: undefined,
    PGHOST: undefined,
    PGSERVICE: undefined,
    PGDATABASE: undefined,
  });
  const { password, hmac } = await ensureSecrets();
  const url = `postgres://postgres:${password}@127.0.0.1:${LOCAL_APP_PORT}/${LOCAL_APP_DATABASE}`;
  assertLocalAppAdminUrl(url);
  await ensureContainer(password);
  const require = createRequire(path.join(root, "package.json"));
  const postgres = require("postgres");
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {} });
  const db = pgDb(sql);
  try {
    const version = (await db.query("SELECT version() AS version, current_database() AS database")).rows[0];
    if (version.database !== LOCAL_APP_DATABASE) throw new Error("Connected to an unexpected database");
    let state = await schemaState(db);
    let applied = false;
    if (!state.clerkSubject && !state.outbox) {
      const { files } = await readPinnedMigrations();
      await applyChain(db, files);
      applied = true;
      state = await schemaState(db);
    } else if (!state.clerkSubject || !state.outbox) {
      throw new Error("Local application database is partially migrated; refusing to drop or continue it");
    }
    if (!state.clerkSubject || !state.outbox || state.journal) {
      throw new Error("Local application schema is missing ownership/transfer tables or has a fabricated journal");
    }
    const count = (await db.query(
      `SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'`,
    )).rows[0].n;
    await mkdir(evidenceDir, { recursive: true });
    const evidence = {
      createdAt: new Date().toISOString(),
      appliedThisRun: applied,
      engine: version.version,
      database: version.database,
      hostClass: "loopback",
      port: LOCAL_APP_PORT,
      container: LOCAL_APP_CONTAINER,
      clerkSubjectColumn: state.clerkSubject,
      transferOutbox: state.outbox,
      drizzleJournalWritten: state.journal,
      publicTableCount: count,
      procedure: "reviewed full-schema reconstruction with the 0003 default adapter",
      nativeProofRepeated: false,
    };
    await writeFile(path.join(evidenceDir, "SCHEMA_EVIDENCE.json"), `${JSON.stringify(evidence, null, 2)}\n`);
    await writeAppEnv(url, hmac);
    console.log(
      `local-app-schema database=${evidence.database} port=${evidence.port} applied=${applied} clerk_subject=${state.clerkSubject} journal=${state.journal} tables=${count}`,
    );
  } finally {
    await sql.end();
  }
}

const invoked = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invoked) {
  main().catch((error) => {
    console.error(redact(error instanceof Error ? error.stack || error.message : error, process.env.POSTGRES_PASSWORD));
    process.exit(1);
  });
}
