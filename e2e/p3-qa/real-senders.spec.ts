/**
 * The actual Vanta and NIL Roster reporter modules, imported from their own
 * repositories, delivering to this receiver. Runs after the 14 journeys and
 * reuses their athletes. Opt-in: set P3_QA_SENDER_REPOS to the directory that
 * holds the `Vanta` and `nil-biz-matcher` checkouts. Without it the spec is
 * blocked, not passed.
 *
 * NIL Roster pairs through the supported flow: the athlete's connect intent,
 * then a signed complete-link from the NIL Roster server. Vanta has no pairing
 * flow in Athlete Houze, so its delivery can only be held for review.
 */
import { createHmac, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { expect, test, type Page } from "@playwright/test";
import ts from "typescript";
import {
  acceptanceRunIsRequired,
  expectNoLoadOrDenial,
  gateAuthenticatedAcceptance,
  selectFixtureAthleteIfNeeded,
} from "../helpers/authenticated-acceptance";
import { createFreshAuthenticatedContextForExistingUser } from "../helpers/fresh-authenticated-context";
import * as qaDb from "../helpers/p3-qa-db";
import { p3QaBaseUrlFailure } from "../../src/lib/ops/p3-qa-fixtures";

type DeliveryResult =
  | { ok: true; status: number; body: unknown; attempts: number }
  | { ok: false; status: number | null; error: string; permanent: boolean; attempts: number };

type NilReporter = {
  buildNilRosterOpportunityReport(input: {
    externalAthleteId: string;
    sourceRecordId: string;
    occurredAt: string;
    status: string;
    category: string;
    environment?: string;
  }): Record<string, unknown> & { eventId: string };
  sendAthleteHouzeReport(report: Record<string, unknown>, config: Record<string, unknown>): Promise<DeliveryResult>;
  signAthleteHouzeBody(rawBody: string, timestampSeconds: number, secret: string): string;
};

type VantaReporter = {
  buildVantaAssessmentReport(input: Record<string, unknown>): Record<string, unknown> & { eventId: string };
  sendAthleteHouzeReport(report: Record<string, unknown>, config: Record<string, unknown>): Promise<DeliveryResult>;
};

function senderRepos(): string | null {
  const dir = process.env.P3_QA_SENDER_REPOS?.trim();
  if (!dir) return null;
  const nil = path.join(dir, "nil-biz-matcher/api/_lib/athleteHouzeReporter.ts");
  const vanta = path.join(dir, "Vanta/src/lib/athlete-houze-reporter.ts");
  return existsSync(nil) && existsSync(vanta) ? dir : null;
}

/**
 * Each reporter is a single TypeScript ES module that imports only node:crypto.
 * Transpile its unmodified source and import that, so the sender code under
 * test is exactly what the sender repository ships.
 */
async function importSenderModule<T>(file: string): Promise<T> {
  const source = readFileSync(file, "utf8");
  expect(source, `${file} imports nothing but node built-ins`).not.toMatch(/from\s+["'](?!node:)/);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    fileName: file,
  });
  const out = path.join(mkdtempSync(path.join(tmpdir(), "p3-qa-sender-")), `${path.basename(file, ".ts")}.mjs`);
  writeFileSync(out, outputText);
  return (await import(pathToFileURL(out).href)) as T;
}

async function loadReporters(dir: string): Promise<{ nil: NilReporter; vanta: VantaReporter }> {
  const nil = await importSenderModule<NilReporter>(
    path.join(dir, "nil-biz-matcher/api/_lib/athleteHouzeReporter.ts"),
  );
  const vanta = await importSenderModule<VantaReporter>(path.join(dir, "Vanta/src/lib/athlete-houze-reporter.ts"));
  return { nil, vanta };
}

/** The Preview stays behind Deployment Protection; senders pass the automation bypass. */
const protectedFetch: typeof fetch = (input, init) => {
  const bypass = process.env.VERCEL_AUTOMATION_BYPASS_SECRET?.trim();
  const headers = new Headers(init?.headers);
  if (bypass) headers.set("x-vercel-protection-bypass", bypass);
  return fetch(input, { ...init, headers });
};

function senderConfig(externalAthleteId: string): Record<string, unknown> {
  return {
    endpoint: new URL("/api/app-reports", process.env.PLAYWRIGHT_BASE_URL!).href,
    hmacSecret: process.env.APP_REPORT_HMAC_SECRET!.trim(),
    mode: "canary",
    canaryExternalAthleteId: externalAthleteId,
    canarySourceAthleteId: externalAthleteId,
    maxAttempts: 1,
    fetchImpl: protectedFetch,
  };
}

async function signedCompleteLink(page: Page, nil: NilReporter, body: Record<string, unknown>) {
  const rawBody = JSON.stringify(body);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = nil.signAthleteHouzeBody(rawBody, timestamp, process.env.APP_REPORT_HMAC_SECRET!.trim());
  return page.request.post("/api/integrations/nil-roster/complete-link", {
    headers: {
      "content-type": "application/json",
      "x-ah-timestamp": String(timestamp),
      "x-ah-signature": `sha256=${signature}`,
      "x-ah-source": "nil_roster",
    },
    data: rawBody,
  });
}

test.describe("P3 QA real sender modules", () => {
  test.beforeEach(() => {
    const failure = p3QaBaseUrlFailure(process.env.PLAYWRIGHT_BASE_URL);
    test.skip(failure !== null, `Blocked, not passed: ${failure ?? ""}`);
    gateAuthenticatedAcceptance(["clerk", "athlete", "parent"]);
    if (!senderRepos() && acceptanceRunIsRequired() && process.env.P3_QA_SENDER_REPOS) {
      throw new Error("P3_QA_SENDER_REPOS does not hold the Vanta and nil-biz-matcher checkouts.");
    }
    test.skip(!senderRepos(), "Blocked, not passed: P3_QA_SENDER_REPOS is not set.");
    expect(process.env.APP_REPORT_HMAC_SECRET?.trim(), "the receiver's HMAC secret").toBeTruthy();
  });

  test.afterAll(async () => {
    await qaDb.closeP3QaDb();
  });

  test("NIL Roster pairs and delivers; Vanta is held for review", async ({ browser }) => {
    const { nil, vanta } = await loadReporters(senderRepos()!);
    const [football] = await qaDb.athletesByName("QA Football Lane");
    const [basketball] = await qaDb.athletesByName("QA Basketball Lane");
    expect(football && basketball, "run after the 14 journeys").toBeTruthy();
    const athlete = await createFreshAuthenticatedContextForExistingUser(browser, process.env.E2E_USER_A_EMAIL!.trim());
    const guardian = await createFreshAuthenticatedContextForExistingUser(browser, process.env.E2E_USER_B_EMAIL!.trim());
    try {
      // Reconnect the same NIL Roster account the journeys disconnected.
      const [previous] = await qaDb.externalIdentities(football!.id, "nil_roster");
      const externalAthleteId = previous?.external_athlete_id ?? randomUUID();
      const heldBefore = (await qaDb.appReports(null, "nil_roster")).length;
      await athlete.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      const intent = await athlete.page.request.post("/api/integrations/nil-roster/connect-intent", {
        data: { athleteId: football!.id },
      });
      expect(intent.status(), "connect intent").toBe(200);
      const { code } = (await intent.json()) as { code: string };
      const linked = await signedCompleteLink(athlete.page, nil, {
        connectCode: code,
        externalAthleteId,
        athleteConsent: true,
        backfillConsented: false,
      });
      expect(linked.status(), "complete link signed by the NIL Roster module").toBe(200);
      expect(await linked.json()).toMatchObject({ athleteId: football!.id, reattachedCount: 0 });
      expect((await qaDb.externalIdentities(football!.id, "nil_roster")).map((row) => row.status)).toEqual([
        "linked",
      ]);
      expect(
        (await qaDb.appReports(null, "nil_roster")).length,
        "deliveries held while disconnected stay held without backfill consent",
      ).toBe(heldBefore);

      // The NIL Roster module builds, signs, and sends the report.
      const sourceRecordId = `p3qa-opp-${randomUUID()}`;
      const report = nil.buildNilRosterOpportunityReport({
        externalAthleteId,
        sourceRecordId,
        occurredAt: new Date().toISOString(),
        status: "active",
        category: "appearance",
        environment: "test",
      });
      const delivered = await nil.sendAthleteHouzeReport(report, senderConfig(externalAthleteId));
      expect(delivered, "NIL Roster delivery").toMatchObject({ ok: true, status: 201 });
      expect((delivered as { body: { athleteId?: string } }).body.athleteId).toBe(football!.id);
      const replay = await nil.sendAthleteHouzeReport(report, senderConfig(externalAthleteId));
      expect(replay, "the same report again is a duplicate").toMatchObject({ ok: true, status: 200 });
      expect((replay as { body: { duplicate?: boolean } }).body.duplicate).toBe(true);
      expect(await qaDb.appReportsByEvent(report.eventId)).toEqual([
        expect.objectContaining({ athlete_id: football!.id, identity_status: "linked" }),
      ]);

      // A report naming a different Houze athlete is quarantined, not re-scoped.
      const claimed = { ...nil.buildNilRosterOpportunityReport({
        externalAthleteId,
        sourceRecordId: `p3qa-opp-${randomUUID()}`,
        occurredAt: new Date().toISOString(),
        status: "active",
        category: "appearance",
        environment: "test",
      }), athleteId: basketball!.id };
      const conflicted = await nil.sendAthleteHouzeReport(claimed, senderConfig(externalAthleteId));
      expect(conflicted).toMatchObject({ ok: true, status: 202 });
      expect(await qaDb.appReportsByEvent(claimed.eventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "conflict" }),
      ]);
      expect(await qaDb.appReports(basketball!.id, "nil_roster")).toEqual([]);

      // Intelligence and the Graph show the stored delivery; nothing is Connected.
      await athlete.page.goto("/dashboard/intelligence?tab=evidence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Intelligence evidence");
      await expect(athlete.page.locator(`[data-source-record="${report.eventId}"]`)).toHaveCount(1, {
        timeout: 30_000,
      });
      await expect(athlete.page.locator(`[data-source-record="${claimed.eventId}"]`)).toHaveCount(0);
      await athlete.page.goto("/dashboard/athlete-graph?tab=sources", { waitUntil: "domcontentloaded" });
      const nilSource = athlete.page.locator('[data-graph-source="nil_roster"]');
      await expect(nilSource).toHaveCount(1, { timeout: 30_000 });
      expect(await nilSource.getAttribute("data-graph-source-status")).toBe("Not connected");
      expect(Number(await nilSource.getAttribute("data-graph-source-reports"))).toBeGreaterThan(0);

      // The other family's athlete receives nothing.
      await guardian.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      await selectFixtureAthleteIfNeeded(guardian.page, "QA Basketball Lane");
      const other = (await (
        await guardian.page.request.get(`/api/app-reports?athleteId=${basketball!.id}`)
      ).json()) as { reports?: unknown[] };
      expect(other.reports ?? []).toEqual([]);

      // The Vanta module's delivery authenticates and is held: no pairing flow exists.
      const vantaExternalId = `vanta-p3qa-${randomUUID()}`;
      const vantaReport = vanta.buildVantaAssessmentReport({
        sourceRecordId: `p3qa-rep-${randomUUID()}`,
        repCaptureId: `p3qa-capture-${randomUUID()}`,
        sourceAthleteId: vantaExternalId,
        externalAthleteId: vantaExternalId,
        occurredAt: new Date().toISOString(),
        movementId: "squat",
        totalScore: 78,
        confidenceScore: 82,
        analysisStatus: "complete",
        manualReviewRequired: false,
        environment: "test",
      });
      const vantaDelivered = await vanta.sendAthleteHouzeReport(vantaReport, senderConfig(vantaExternalId));
      expect(vantaDelivered, "Vanta delivery").toMatchObject({ ok: true, status: 202 });
      expect(await qaDb.appReportsByEvent(vantaReport.eventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "unresolved" }),
      ]);

      const forgedBody = JSON.stringify(report);
      const forged = await athlete.page.request.post("/api/app-reports", {
        headers: {
          "content-type": "application/json",
          "x-ah-timestamp": String(Math.floor(Date.now() / 1000)),
          "x-ah-signature": `sha256=${createHmac("sha256", "not-the-secret").update(forgedBody).digest("hex")}`,
        },
        data: forgedBody,
      });
      expect(forged.status()).toBe(401);
    } finally {
      await guardian.context.close();
      await athlete.context.close();
    }
  });
});
