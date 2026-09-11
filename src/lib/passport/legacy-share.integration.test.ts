/**
 * Adapter-backed synthetic fixtures for legacy Passport sharing.
 * Uses the supported postgres.js Drizzle adapter against the isolated
 * preview database. Never writes to production or beta.
 */
import { createElement } from "react";
import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PublicPassportShareDocument } from "@/components/passport/PublicPassportShareDocument";
import { getDb } from "@/db/client";
import {
  athletes,
  athletePassports,
  passportProofCards,
  passportShareLinks,
  reviewEvents,
  users,
} from "@/db/schema";
import {
  PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  isClassifiedProductionDatabase,
  previewDatabaseAssertionAccepted,
} from "@/lib/deployment/preview-environment";
import {
  approvePassport,
  createPassportShareLink,
  getPassportByShareToken,
} from "@/lib/passport";
import {
  buildApprovedShareScope,
  SHARE_REVIEW_REQUIRED_MESSAGE,
  type ProofCardShareFields,
} from "./approved-share-scope";

const previewUrl = process.env.DATABASE_URL?.trim() ?? "";
const previewReady =
  previewDatabaseAssertionAccepted(process.env.PREVIEW_DATABASE_ASSERTION) &&
  Boolean(previewUrl) &&
  !isClassifiedProductionDatabase(
    previewUrl,
    process.env.PRODUCTION_DATABASE_HOST_FINGERPRINT ??
      PRODUCTION_DATABASE_HOST_FINGERPRINT_DEFAULT,
  );

const MARKER = {
  scoped: "MARKER_SCOPED_VISIBLE_alpha",
  rejected: "MARKER_REJECTED_bravo",
  private: "MARKER_PRIVATE_charlie",
  excluded: "MARKER_EXCLUDED_delta",
  unlinked: "MARKER_UNLINKED_echo",
  postApproval: "MARKER_POST_APPROVAL_golf",
  legacy: "MARKER_LEGACY_NOSCOPE_hotel",
  invalid: "MARKER_INVALID_SCOPE_india",
  withdrawn: "MARKER_WITHDRAWN_juliet",
  rereview: "MARKER_REREVIEW_kilo",
} as const;

function htmlFor(result: Awaited<ReturnType<typeof getPassportByShareToken>>) {
  if (!result.found || !result.passport) return "";
  return renderToStaticMarkup(
    createElement(PublicPassportShareDocument, {
      audience: result.audience,
      passport: result.passport,
    }),
  );
}

describe.skipIf(!previewReady)("legacy share adapter fixtures (preview postgres)", () => {
  // Lazy: Vitest still evaluates skipped describe bodies, so getDb() here
  // would throw in CI where DATABASE_URL is unset.
  let db: ReturnType<typeof getDb>;
  const ids: {
    userId: string;
    athleteId: string;
    passportId: string;
    linkIds: string[];
    cardIds: string[];
  } = {
    userId: randomUUID(),
    athleteId: randomUUID(),
    passportId: randomUUID(),
    linkIds: [],
    cardIds: [],
  };

  async function cleanup() {
    await db.delete(passportShareLinks).where(eq(passportShareLinks.athleteId, ids.athleteId));
    await db.delete(passportProofCards).where(eq(passportProofCards.athleteId, ids.athleteId));
    await db.delete(reviewEvents).where(eq(reviewEvents.athleteId, ids.athleteId));
    await db.delete(athletePassports).where(eq(athletePassports.id, ids.passportId));
    await db.delete(athletes).where(eq(athletes.id, ids.athleteId));
    await db.delete(users).where(eq(users.id, ids.userId));
  }

  beforeAll(async () => {
    db = getDb();
    await cleanup();
    const stamp = `synthetic-share-${ids.athleteId.slice(0, 8)}`;
    await db.insert(users).values({
      id: ids.userId,
      email: `${stamp}@synthetic.preview.athletehouze.test`,
      fullName: `Synthetic Share Fixture ${stamp}`,
      role: "athlete",
    });
    await db.insert(athletes).values({
      id: ids.athleteId,
      userId: ids.userId,
      gradYear: 2027,
      displayName: `Synthetic Share Fixture ${stamp}`,
      classification: "adult",
      primarySport: "football",
    });
    await db.insert(athletePassports).values({
      id: ids.passportId,
      athleteId: ids.athleteId,
      status: "published",
      visibility: "private_share",
      displayName: `Synthetic Share Fixture ${stamp}`,
      headline: "Synthetic fixture — not a live athlete",
      sport: "Football",
      readinessScore: 80,
      humanReviewRequired: true,
      approvalStatus: "approved",
      publishedAt: new Date(),
      metadata: {},
    });
  });

  afterAll(async () => {
    await cleanup();
  });

  async function insertCard(
    overrides: Partial<ProofCardShareFields> & { title: string; proofKey: string },
  ) {
    const id = randomUUID();
    ids.cardIds.push(id);
    await db.insert(passportProofCards).values({
      id,
      athleteId: ids.athleteId,
      passportId: overrides.passportId === undefined ? ids.passportId : overrides.passportId,
      proofKey: overrides.proofKey,
      proofType: "performance",
      title: overrides.title,
      summary: overrides.summary ?? `${overrides.title} summary`,
      metricLabel: overrides.metricLabel ?? "metric",
      metricValue: overrides.metricValue ?? "1",
      evidenceUrl: overrides.evidenceUrl ?? null,
      confidenceScore: overrides.confidenceScore ?? 80,
      visibility: overrides.visibility ?? "private_share",
      approvalStatus: overrides.approvalStatus ?? "approved",
      metadata: overrides.metadata ?? {},
    });
    const [row] = await db
      .select()
      .from(passportProofCards)
      .where(eq(passportProofCards.id, id))
      .limit(1);
    return row!;
  }

  async function insertLink(token: string) {
    const [row] = await db
      .insert(passportShareLinks)
      .values({
        athleteId: ids.athleteId,
        passportId: ids.passportId,
        shareToken: token,
        audience: "coach",
        status: "active",
        title: "Synthetic coach share",
        metadata: { createdVia: "legacy-share-fixture" },
      })
      .returning({ id: passportShareLinks.id });
    ids.linkIds.push(row!.id);
    return token;
  }

  async function replaceMetadata(metadata: Record<string, unknown>) {
    await db
      .update(athletePassports)
      .set({ metadata, updatedAt: new Date() })
      .where(eq(athletePassports.id, ids.passportId));
  }

  async function loadCards() {
    return db
      .select()
      .from(passportProofCards)
      .where(eq(passportProofCards.passportId, ids.passportId));
  }

  it("legacy approved/shareable cards with no scope stay out of public HTML", async () => {
    const card = await insertCard({
      title: MARKER.legacy,
      proofKey: `legacy-${randomUUID()}`,
      approvalStatus: "approved",
      visibility: "private_share",
    });
    expect(card.approvalStatus).toBe("approved");
    expect(card.visibility).toBe("private_share");
    await replaceMetadata({});
    const token = await insertLink(`legacy-${randomUUID()}`);
    const result = await getPassportByShareToken(db, token);
    expect(result.found).toBe(true);
    const html = htmlFor(result);
    expect(html).toContain("Synthetic Share Fixture");
    expect(html).not.toContain(MARKER.legacy);
    expect(result.passport?.proofCards).toEqual([]);
  });

  it("invalid review scopes authorize no coach-visible proof", async () => {
    await insertCard({
      title: MARKER.invalid,
      proofKey: `invalid-${randomUUID()}`,
    });
    await replaceMetadata({
      approvedShareScope: { version: 99, reviewedAt: "x", reviewedBy: "y", cards: [] },
    });
    const token = await insertLink(`invalid-${randomUUID()}`);
    const html = htmlFor(await getPassportByShareToken(db, token));
    expect(html).not.toContain(MARKER.invalid);
  });

  it("establishes rejected, private, excluded, unlinked, and post-approval rows then keeps them out of HTML", async () => {
    const included = await insertCard({
      title: MARKER.scoped,
      proofKey: `scoped-${randomUUID()}`,
      summary: "Reviewed scoped summary",
      confidenceScore: 77,
    });
    const rejected = await insertCard({
      title: MARKER.rejected,
      proofKey: `rejected-${randomUUID()}`,
      approvalStatus: "rejected",
    });
    const privatized = await insertCard({
      title: MARKER.private,
      proofKey: `private-${randomUUID()}`,
      visibility: "internal",
    });
    const excluded = await insertCard({
      title: MARKER.excluded,
      proofKey: `excluded-${randomUUID()}`,
      metadata: { excludedFromShare: true },
    });
    const unlinked = await insertCard({
      title: MARKER.unlinked,
      proofKey: `unlinked-${randomUUID()}`,
      passportId: null,
    });
    expect(rejected.approvalStatus).toBe("rejected");
    expect(privatized.visibility).toBe("internal");
    expect(excluded.metadata?.excludedFromShare).toBe(true);
    expect(unlinked.passportId).toBeNull();

    const scope = buildApprovedShareScope(
      [included, rejected, privatized, excluded, unlinked],
      {
        athleteId: ids.athleteId,
        passportId: ids.passportId,
        reviewedBy: "Synthetic Reviewer",
      },
    );
    await replaceMetadata({ approvedShareScope: scope });
    const post = await insertCard({
      title: MARKER.postApproval,
      proofKey: `post-${randomUUID()}`,
    });
    expect(post.approvalStatus).toBe("approved");

    const token = await insertLink(`scoped-${randomUUID()}`);
    const result = await getPassportByShareToken(db, token);
    const html = htmlFor(result);
    expect(html).toContain(MARKER.scoped);
    expect(html).toContain("Reviewed scoped summary");
    expect(html).toContain("Reviewed confidence: 77");
    expect(html).not.toMatch(
      /MARKER_REJECTED|MARKER_PRIVATE|MARKER_EXCLUDED|MARKER_UNLINKED|MARKER_POST_APPROVAL/,
    );
    await expect(
      createPassportShareLink(db, {
        athleteId: ids.athleteId,
        passportId: ids.passportId,
        audience: "coach",
        actor: {
          userId: ids.userId,
          athleteId: ids.athleteId,
          label: "Synthetic owner",
          role: "athlete",
          relationshipType: "athlete_self",
        },
      }),
    ).resolves.toMatchObject({ sharePath: expect.stringMatching(/^\/passport\/share\//) });
  });

  it("honors withdrawal after prior publication and recovers only via explicit re-review", async () => {
    const withdrawn = await insertCard({
      title: MARKER.withdrawn,
      proofKey: `withdrawn-${randomUUID()}`,
    });
    const scope = buildApprovedShareScope([withdrawn], {
      athleteId: ids.athleteId,
      passportId: ids.passportId,
      reviewedBy: "Synthetic Reviewer",
    });
    await replaceMetadata({ approvedShareScope: scope });
    const token = await insertLink(`withdrawn-${randomUUID()}`);
    const before = htmlFor(await getPassportByShareToken(db, token));
    expect(before).toContain(MARKER.withdrawn);

    await db
      .update(passportProofCards)
      .set({
        approvalStatus: "rejected",
        visibility: "internal",
        updatedAt: new Date(),
      })
      .where(eq(passportProofCards.id, withdrawn.id));
    const afterWithdraw = htmlFor(await getPassportByShareToken(db, token));
    expect(afterWithdraw).not.toContain(MARKER.withdrawn);

    const added = await insertCard({
      title: MARKER.rereview,
      proofKey: `rereview-${randomUUID()}`,
      approvalStatus: "draft",
      visibility: "internal",
    });
    await db
      .update(passportProofCards)
      .set({
        approvalStatus: "draft",
        visibility: "internal",
        updatedAt: new Date(),
      })
      .where(eq(passportProofCards.id, withdrawn.id));

    await approvePassport(db, ids.passportId, {
      id: ids.userId,
      label: "Synthetic Reviewer",
      role: "parent",
    });
    const stored = await loadCards();
    const addedLive = stored.find((row) => row.id === added.id);
    expect(addedLive?.approvalStatus).toBe("approved");
    expect(addedLive?.visibility).toBe("private_share");
    const recovered = htmlFor(await getPassportByShareToken(db, token));
    expect(recovered).toContain(MARKER.rereview);
    expect(recovered).toContain(MARKER.withdrawn);
  });

  it("refuses new share links until a valid review scope exists", async () => {
    await replaceMetadata({});
    await expect(
      createPassportShareLink(db, {
        athleteId: ids.athleteId,
        passportId: ids.passportId,
        audience: "coach",
        actor: {
          userId: ids.userId,
          athleteId: ids.athleteId,
          label: "Synthetic owner",
          role: "athlete",
          relationshipType: "athlete_self",
        },
      }),
    ).rejects.toThrow(SHARE_REVIEW_REQUIRED_MESSAGE);
  });
});
