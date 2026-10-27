/**
 * The actual Vanta and NIL Roster reporter modules, imported from their own
 * repositories, delivering to this receiver. Runs after the 14 journeys and
 * reuses their athletes. Opt-in: set P3_QA_SENDER_REPOS to the directory that
 * holds the `Vanta` and `nil-biz-matcher` checkouts. Without it the spec is
 * blocked, not passed.
 *
 * Both pair through the supported flow: the athlete creates a one-time code in
 * Athlete Houze, then the sender server redeems it with a signed complete-link
 * carrying the athlete's consent. Only then does a delivery attach.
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

const ARTIFACT_DIR = process.env.P3_QA_ARTIFACT_DIR?.trim() || "test-results/p3-qa-artifacts";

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
  signAthleteHouzeBody(rawBody: string, timestampSeconds: number, secret: string): string;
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

type IdentityRow = { external_athlete_id: string; status: string };

/**
 * Pairing history accumulates. Assertions name the identity this run created
 * and leave older disconnected rows in place.
 */
async function expectCurrentPairing(
  athleteId: string,
  sourceApp: string,
  externalAthleteId: string,
  historicalDisconnectedIds: readonly string[],
) {
  const rows = (await qaDb.externalIdentities(athleteId, sourceApp)) as IdentityRow[];
  const linked = rows.filter((row) => row.status === "linked");
  expect(linked.map((row) => row.external_athlete_id)).toEqual([externalAthleteId]);
  for (const id of historicalDisconnectedIds) {
    expect(rows.find((row) => row.external_athlete_id === id)?.status).toBe("disconnected");
  }
  expect(rows.some((row) => row.external_athlete_id === externalAthleteId && row.status !== "linked")).toBe(
    false,
  );
}

/**
 * The shipped Vanta reporter signs report bodies and does not export a link
 * helper. Pairing uses that same signer against the receiver's complete-link
 * route, which is the request the sender is able to make.
 */
async function signedVantaCompleteLink(page: Page, vanta: VantaReporter, body: Record<string, unknown>) {
  const rawBody = JSON.stringify(body);
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = vanta.signAthleteHouzeBody(rawBody, timestamp, process.env.APP_REPORT_HMAC_SECRET!.trim());
  return page.request.post("/api/integrations/vanta/complete-link", {
    headers: {
      "content-type": "application/json",
      "x-ah-timestamp": String(timestamp),
      "x-ah-signature": `sha256=${signature}`,
    },
    data: rawBody,
  });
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

  test("NIL Roster and Vanta pair and deliver; unpaired deliveries are held", async ({ browser }) => {
    const { nil, vanta } = await loadReporters(senderRepos()!);
    const [football] = await qaDb.athletesByName("QA Football Lane");
    const [basketball] = await qaDb.athletesByName("QA Basketball Lane");
    expect(football && basketball, "run after the 14 journeys").toBeTruthy();
    const athlete = await createFreshAuthenticatedContextForExistingUser(browser, process.env.E2E_USER_A_EMAIL!.trim());
    const guardian = await createFreshAuthenticatedContextForExistingUser(browser, process.env.E2E_USER_B_EMAIL!.trim());
    try {
      await athlete.page.goto("/dashboard", { waitUntil: "domcontentloaded" });
      // A fresh external id. The oldest historical row is not this run's identity.
      const externalAthleteId = randomUUID();
      const nilBefore = await qaDb.externalIdentities(football!.id, "nil_roster");
      if (nilBefore.some((row) => row.status === "linked")) {
        const withdrawn = await athlete.page.request.post("/api/integrations/nil-roster/disconnect", {
          data: { athleteId: football!.id },
        });
        expect(withdrawn.status(), "withdraw the previous NIL Roster link").toBe(200);
      }
      const historicalNilDisconnected = (await qaDb.externalIdentities(football!.id, "nil_roster"))
        .filter((row) => row.status === "disconnected")
        .map((row) => row.external_athlete_id);
      const heldBefore = (await qaDb.appReports(null, "nil_roster")).length;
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
      await expectCurrentPairing(football!.id, "nil_roster", externalAthleteId, historicalNilDisconnected);
      expect(
        (await qaDb.externalIdentities(basketball!.id, "nil_roster")).some(
          (row) => row.external_athlete_id === externalAthleteId,
        ),
        "the other athlete does not receive this NIL Roster identity",
      ).toBe(false);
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

      const nilWithdrawn = await athlete.page.request.post("/api/integrations/nil-roster/disconnect", {
        data: { athleteId: football!.id },
      });
      expect(nilWithdrawn.status(), "withdraw NIL Roster consent").toBe(200);
      const afterNilDisconnect = nil.buildNilRosterOpportunityReport({
        externalAthleteId,
        sourceRecordId: `p3qa-opp-${randomUUID()}`,
        occurredAt: new Date().toISOString(),
        status: "active",
        category: "appearance",
        environment: "test",
      });
      expect(
        await nil.sendAthleteHouzeReport(afterNilDisconnect, senderConfig(externalAthleteId)),
        "NIL Roster delivery after consent withdrawal",
      ).toMatchObject({ ok: true, status: 202 });
      expect(await qaDb.appReportsByEvent(afterNilDisconnect.eventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "unresolved" }),
      ]);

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

      // Before pairing, the Vanta module's delivery authenticates and is held.
      const vantaExternalId = randomUUID();
      const vantaAssessment = () =>
        vanta.buildVantaAssessmentReport({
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
      const heldVanta = vantaAssessment();
      const vantaHeld = await vanta.sendAthleteHouzeReport(heldVanta, senderConfig(vantaExternalId));
      expect(vantaHeld, "unpaired Vanta delivery").toMatchObject({ ok: true, status: 202 });
      expect(await qaDb.appReportsByEvent(heldVanta.eventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "unresolved" }),
      ]);

      // The guardian reviews the football athlete (Journey 9) but was never invited to soccer.
      const [soccer] = await qaDb.athletesByName("QA Soccer Lane");
      expect(soccer, "soccer athlete from Journey 1").toBeTruthy();
      const foreignIntent = await guardian.page.request.post("/api/integrations/vanta/connect-intent", {
        data: { athleteId: soccer!.id },
      });
      expect([401, 403, 404], "Vanta code for an athlete the guardian was never invited to").toContain(foreignIntent.status());

      // The athlete creates the code in Intelligence; the Vanta module redeems it.
      await athlete.page.goto("/dashboard/intelligence?tab=evidence", { waitUntil: "domcontentloaded" });
      await expectNoLoadOrDenial(athlete.page, "Intelligence evidence (Vanta pairing)");
      const vantaCard = athlete.page.locator("section[data-vanta-connection]");
      await expect(vantaCard).toBeVisible({ timeout: 30_000 });
      if ((await vantaCard.getAttribute("data-vanta-connection")) === "connected") {
        await vantaCard.getByRole("button", { name: "Disconnect Vanta" }).click();
        await expect(vantaCard).toHaveAttribute("data-vanta-connection", "disconnected");
      }
      const historicalVantaDisconnected = (await qaDb.externalIdentities(football!.id, "vanta"))
        .filter((row) => row.status === "disconnected")
        .map((row) => row.external_athlete_id);
      await vantaCard.getByRole("button", { name: "Create Vanta pairing code" }).click();
      const vantaCode = (await athlete.page.getByTestId("vanta-pairing-code").textContent())?.trim() ?? "";
      expect(vantaCode).toMatch(/^AHVA-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      const vantaLink = {
        connectCode: vantaCode,
        externalAthleteId: vantaExternalId,
        athleteConsent: true as const,
      };
      const vantaLinked = await signedVantaCompleteLink(athlete.page, vanta, vantaLink);
      expect(vantaLinked.status(), "Vanta module signs the pairing request").toBe(200);
      expect(await vantaLinked.json()).toMatchObject({ status: "linked", reattachedCount: 0 });
      const reused = await signedVantaCompleteLink(athlete.page, vanta, {
        connectCode: vantaCode,
        externalAthleteId: randomUUID(),
        athleteConsent: true,
      });
      expect(reused.status(), "a used code links nothing").toBe(400);
      expect(await reused.json()).toMatchObject({ code: "CONNECT_CODE_INVALID" });
      await expectCurrentPairing(football!.id, "vanta", vantaExternalId, historicalVantaDisconnected);
      expect(
        (await qaDb.externalIdentities(basketball!.id, "vanta")).some(
          (row) => row.external_athlete_id === vantaExternalId,
        ),
        "the other athlete does not receive this Vanta identity",
      ).toBe(false);
      expect(await qaDb.appReportsByEvent(heldVanta.eventId), "no backfill without consent").toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "unresolved" }),
      ]);
      await vantaCard.getByRole("button", { name: "Check Vanta status" }).click();
      await expect(vantaCard).toHaveAttribute("data-vanta-connection", "connected");

      // After pairing, the Vanta module's delivery attaches to this athlete only.
      const vantaReport = vantaAssessment();
      const vantaDelivered = await vanta.sendAthleteHouzeReport(vantaReport, senderConfig(vantaExternalId));
      expect(vantaDelivered, "paired Vanta delivery").toMatchObject({ ok: true, status: 201 });
      expect((vantaDelivered as { body: { athleteId?: string } }).body.athleteId).toBe(football!.id);
      const vantaReplay = await vanta.sendAthleteHouzeReport(vantaReport, senderConfig(vantaExternalId));
      expect(vantaReplay, "the same Vanta report again is a duplicate").toMatchObject({ ok: true, status: 200 });
      expect((vantaReplay as { body: { duplicate?: boolean } }).body.duplicate).toBe(true);
      expect(await qaDb.appReportsByEvent(vantaReport.eventId)).toEqual([
        expect.objectContaining({ athlete_id: football!.id, identity_status: "linked" }),
      ]);
      await athlete.page.goto("/dashboard/intelligence?tab=evidence", { waitUntil: "domcontentloaded" });
      await expect(athlete.page.locator(`[data-source-record="${vantaReport.eventId}"]`)).toHaveCount(1, {
        timeout: 30_000,
      });
      await expect(athlete.page.locator(`[data-source-record="${heldVanta.eventId}"]`)).toHaveCount(0);
      await athlete.page.goto("/dashboard/athlete-graph?tab=sources", { waitUntil: "domcontentloaded" });
      const vantaSource = athlete.page.locator('[data-graph-source="vanta"]');
      await expect(vantaSource).toHaveCount(1, { timeout: 30_000 });
      expect(
        await vantaSource.getAttribute("data-graph-source-status"),
        "a test-environment sender never marks Vanta Connected",
      ).toBe("Not connected");
      expect(Number(await vantaSource.getAttribute("data-graph-source-reports"))).toBeGreaterThan(0);
      await athlete.page.screenshot({ path: `${ARTIFACT_DIR}/athlete-graph-vanta-paired.png` });

      // Withdraw consent while the link is still active. A later conflicting
      // claim quarantines that identity and removes the Disconnect button.
      await athlete.page.goto("/dashboard/intelligence?tab=evidence", { waitUntil: "domcontentloaded" });
      await expect(vantaCard).toHaveAttribute("data-vanta-connection", "connected", { timeout: 30_000 });
      await vantaCard.getByRole("button", { name: "Disconnect Vanta" }).click();
      await expect(vantaCard).toHaveAttribute("data-vanta-connection", "disconnected");
      const afterDisconnect = vantaAssessment();
      expect(
        await vanta.sendAthleteHouzeReport(afterDisconnect, senderConfig(vantaExternalId)),
        "delivery after disconnect",
      ).toMatchObject({ ok: true, status: 202 });
      expect(await qaDb.appReportsByEvent(afterDisconnect.eventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "unresolved" }),
      ]);

      const quarantinedExternalId = randomUUID();
      await vantaCard.getByRole("button", { name: "Create Vanta pairing code" }).click();
      const quarantineCode = (await athlete.page.getByTestId("vanta-pairing-code").textContent())?.trim() ?? "";
      expect(quarantineCode).toMatch(/^AHVA-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      const quarantineLinked = await signedVantaCompleteLink(athlete.page, vanta, {
        connectCode: quarantineCode,
        externalAthleteId: quarantinedExternalId,
        athleteConsent: true,
      });
      expect(quarantineLinked.status(), "pair the identity that the conflict will quarantine").toBe(200);
      await expectCurrentPairing(football!.id, "vanta", quarantinedExternalId, [
        ...historicalVantaDisconnected,
        vantaExternalId,
      ]);
      const vantaClaimed = {
        ...vanta.buildVantaAssessmentReport({
          sourceRecordId: `p3qa-rep-${randomUUID()}`,
          repCaptureId: `p3qa-capture-${randomUUID()}`,
          sourceAthleteId: quarantinedExternalId,
          externalAthleteId: quarantinedExternalId,
          occurredAt: new Date().toISOString(),
          movementId: "squat",
          totalScore: 78,
          confidenceScore: 82,
          analysisStatus: "complete",
          manualReviewRequired: false,
          environment: "test",
        }),
        athleteId: basketball!.id,
      };
      const vantaConflict = await vanta.sendAthleteHouzeReport(vantaClaimed, senderConfig(quarantinedExternalId));
      expect(vantaConflict, "a Vanta report naming another athlete is quarantined").toMatchObject({
        ok: true,
        status: 202,
      });
      expect(await qaDb.appReportsByEvent(vantaClaimed.eventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "conflict" }),
      ]);
      expect(
        (await qaDb.externalIdentities(football!.id, "vanta")).find(
          (row) => row.external_athlete_id === quarantinedExternalId,
        )?.status,
        "the conflicting identity is quarantined",
      ).toBe("conflict");
      expect(
        (await qaDb.externalIdentities(football!.id, "vanta")).find(
          (row) => row.external_athlete_id === vantaExternalId,
        )?.status,
        "the withdrawn identity stays disconnected",
      ).toBe("disconnected");
      expect(await qaDb.appReports(basketball!.id, "vanta")).toEqual([]);
      const afterQuarantine = vanta.buildVantaAssessmentReport({
        sourceRecordId: `p3qa-rep-${randomUUID()}`,
        repCaptureId: `p3qa-capture-${randomUUID()}`,
        sourceAthleteId: quarantinedExternalId,
        externalAthleteId: quarantinedExternalId,
        occurredAt: new Date().toISOString(),
        movementId: "squat",
        totalScore: 78,
        confidenceScore: 82,
        analysisStatus: "complete",
        manualReviewRequired: false,
        environment: "test",
      });
      expect(
        await vanta.sendAthleteHouzeReport(afterQuarantine, senderConfig(quarantinedExternalId)),
        "a quarantined identity receives nothing further",
      ).toMatchObject({ ok: true, status: 202 });
      expect(await qaDb.appReportsByEvent(afterQuarantine.eventId)).toEqual([
        expect.objectContaining({ athlete_id: null, identity_status: "conflict" }),
      ]);
      await vantaCard.getByRole("button", { name: "Check Vanta status" }).click();
      await expect(vantaCard).toHaveAttribute("data-vanta-connection", "conflict");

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
