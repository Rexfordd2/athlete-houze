/**
 * Guardian-controlled account foundation — deterministic acceptance tests.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { PUBLIC_COLLEGE_OPPORTUNITIES } from "@/lib/athlete-houze/public-college-opportunities";
import { isPrivateOnboardingLegalAllowed } from "@/lib/privacy/legal-documents";
import { PUBLIC_PREVIEW_TARGET_LIMIT } from "@/lib/recruiting-board/public-preview-match";
import {
  DOCUMENTED_INTAKE_FIXTURE,
  __resetSessionAthleteForTests,
  buildSessionSnapshot,
  clearSessionAthlete,
  commitSessionIntake,
  getSessionSnapshot,
} from "@/lib/session-athlete";

import { resolveAgeBandEntry, mayBeginSavedAccountOnboarding } from "./age-band-entry";
import {
  authorizeSharing,
  authorizePrivateProfileWrite,
  authorizeInvitationIssue,
  authorizeAutomatedOutreach,
  authorizeNilExecution,
} from "./authorization";
import {
  assertConsentEventImmutable,
  createConsentEvent,
  deriveConsentGrantFromLedger,
  rejectClientConsentProof,
} from "./consent-ledger";
import {
  assertScopeNotBundled,
  disabledScopes,
  isConsentScopeEnabledForPhase,
  isModelTrainingAllowed,
} from "./consent-scopes";
import { evaluatePrivateProfileEligibility } from "./eligibility";
import {
  GUARDIAN_ACCOUNT_FLAG_KEYS,
  readGuardianAccountFlags,
  isPrivateProfileSavingEnabled,
  isPublicAthleteProfilesEnabled,
  isSponsorDiscoveryEnabled,
} from "./feature-flags";
import {
  acceptMinorInvitation,
  attestGuardianRelationship,
  createFamilyShell,
  issueMinorInvitation,
  recordGuardianStorageApproval,
} from "./family-onboarding";
import {
  buildInvitationEmailSubject,
  defaultGuardianAssuranceAfterAttestation,
  evaluateInvitationConsumption,
  generateInvitationToken,
  hashInvitationToken,
  invitationSubjectContainsAthleteData,
  issueGuardianInvitation,
  ASSURANCE_LABELS,
} from "./invitation";
import { createDisabledInvitationDelivery, toSafeDeliveryLog } from "./invitation-delivery";
import { readGuardianLegalDocumentGate } from "./legal-document-gate";
import { createMemoryGuardianAccountRepository } from "./memory-repository";
import {
  attemptAutomaticAdultTransition,
  createOwnershipTransitionRequest,
  advanceOwnershipTransition,
  wouldOrphanMinorProfile,
} from "./ownership-transition";
import {
  MINOR_FORBIDDEN_CAPABILITIES,
  minorMayPublishOrShare,
  partyMayEventually,
  SUPPORT_ACCESS_POLICY,
} from "./permissions";
import { evaluateProductionPersistenceGate } from "./persistence-gate";
import {
  createPrivacyRequest,
  deletionCreatesEligibilityHold,
  revocationCreatesEligibilityHold,
  transitionPrivacyRequest,
  cancelPrivacyRequest,
} from "./privacy-requests";
import { buildAccountReadinessView } from "./readiness";
import {
  assertNoSensitiveLogContent,
  buildSafeAgeBandAnalytics,
  redactGuardianMetadata,
  urlContainsAthleteData,
} from "./redaction";
import { createUnavailableProductionRepository } from "./repository";

const root = process.cwd();

function read(rel: string): string {
  return readFileSync(path.join(root, rel), "utf8");
}

const VALID_HASH = createHash("sha256").update("counsel-doc").digest("hex");

const LEGAL_READY_ENV = {
  LEGAL_TERMS_DOCUMENT_ID: "terms-doc",
  LEGAL_TERMS_VERSION: "terms-2026-08-01-counsel",
  LEGAL_TERMS_CONTENT_HASH: VALID_HASH,
  LEGAL_PRIVACY_DOCUMENT_ID: "privacy-doc",
  LEGAL_PRIVACY_VERSION: "privacy-2026-08-01-counsel",
  LEGAL_PRIVACY_CONTENT_HASH: VALID_HASH,
  LEGAL_GUARDIAN_APPROVAL_DOCUMENT_ID: "guardian-doc",
  LEGAL_GUARDIAN_APPROVAL_VERSION: "guardian-approval-2026-08-01",
  LEGAL_GUARDIAN_APPROVAL_CONTENT_HASH: VALID_HASH,
  LEGAL_DOCUMENTS_EFFECTIVE_AT: "2026-01-01T00:00:00.000Z",
  LEGAL_COUNSEL_APPROVAL_STATUS: "approved",
  GUARDIAN_ACCOUNTS_ENABLED: "true",
  PRIVATE_PROFILE_SAVING_ENABLED: "true",
  GUARDIAN_ACCOUNT_MIGRATION_AUTHORIZED: "true",
  GUARDIAN_ACCOUNT_PRODUCTION_PERSISTENCE_READY: "true",
  DATABASE_URL: "postgresql://example/db",
} as const;

describe("guardian-controlled account foundation", () => {
  it("1. under-13 users cannot begin saved-account onboarding", () => {
    const decision = resolveAgeBandEntry("under_13");
    expect(decision.mayBeginSavedAccountOnboarding).toBe(false);
    expect(mayBeginSavedAccountOnboarding("under_13")).toBe(false);
    expect(decision.nextStep).toBe("session_only");
  });

  it("2. under-13 handling collects no identifying information", () => {
    const decision = resolveAgeBandEntry("under_13");
    expect(decision.collectsIdentifyingInformation).toBe(false);
    expect(decision.analyticsEvent).toBeNull();
    const analytics = buildSafeAgeBandAnalytics({ ageBand: "under_13" });
    expect(analytics.recorded).toBe(false);
    expect(analytics.event).toBeNull();
  });

  it("3. ages 13–17 require a guardian-controlled relationship", () => {
    const decision = resolveAgeBandEntry("ages_13_17");
    expect(decision.ageBand).toBe("ages_13_17");
    expect(decision.controlModel).toBe("guardian_controlled");
    if (decision.ageBand !== "ages_13_17") throw new Error("expected minor band");
    expect(decision.emailProvesLegalGuardianship).toBe(false);
    const eligibility = evaluatePrivateProfileEligibility({
      ageBand: "ages_13_17",
      activeController: "none",
      guardianRelationship: null,
      privateStorageConsent: null,
      deletionHold: false,
      revocationHold: false,
      accessPaused: false,
      env: LEGAL_READY_ENV,
    });
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.reasonCodes).toContain("guardian_required");
  });

  it("4. ages 18+ use self-controlled ownership", () => {
    const decision = resolveAgeBandEntry("ages_18_plus");
    expect(decision.ageBand).toBe("ages_18_plus");
    expect(decision.controlModel).toBe("self_controlled");
    if (decision.ageBand !== "ages_18_plus") throw new Error("expected adult band");
    expect(decision.mayCreateSavedProfile).toBe(false);
    const eligibility = evaluatePrivateProfileEligibility({
      ageBand: "ages_18_plus",
      activeController: "guardian",
      guardianRelationship: null,
      privateStorageConsent: null,
      deletionHold: false,
      revocationHold: false,
      accessPaused: false,
      env: LEGAL_READY_ENV,
    });
    expect(eligibility.reasonCodes).toContain("adult_control_required");
  });

  it("5. email control is not represented as guardian identity verification", () => {
    const statuses = defaultGuardianAssuranceAfterAttestation({
      emailControlVerified: true,
      relationshipAttested: true,
      approvalRecorded: true,
    });
    const labels = statuses.map((s) => ASSURANCE_LABELS[s]);
    expect(labels).toContain("Email control verified");
    expect(labels).toContain("Guardian relationship attested");
    expect(labels).toContain("Identity assurance not configured");
    expect(labels.join(" ")).not.toMatch(/identity verified|legally verified/i);
    const readiness = read("src/components/account/AccountReadinessPanel.tsx");
    expect(readiness).not.toMatch(/verified guardian/i);
  });

  it("6. missing legal documents fail closed", () => {
    const gate = readGuardianLegalDocumentGate({});
    expect(gate.ready).toBe(false);
    const eligibility = evaluatePrivateProfileEligibility({
      ageBand: "ages_18_plus",
      activeController: "adult_athlete",
      guardianRelationship: null,
      privateStorageConsent: {
        id: "g1",
        familyAccountId: null,
        subjectMembershipId: "m1",
        scope: "private_profile_storage",
        status: "active",
        legalDocuments: [],
        acceptedEventId: "e1",
        revokedEventId: null,
        updatedAt: new Date().toISOString(),
      },
      deletionHold: false,
      revocationHold: false,
      accessPaused: false,
      env: {
        GUARDIAN_ACCOUNTS_ENABLED: "true",
        PRIVATE_PROFILE_SAVING_ENABLED: "true",
        GUARDIAN_ACCOUNT_MIGRATION_AUTHORIZED: "true",
        GUARDIAN_ACCOUNT_PRODUCTION_PERSISTENCE_READY: "true",
        DATABASE_URL: "postgresql://example/db",
      },
    });
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.reasonCodes).toContain("legal_documents_not_configured");
  });

  it("7. placeholder legal versions are rejected", () => {
    const gate = readGuardianLegalDocumentGate({
      ...LEGAL_READY_ENV,
      LEGAL_TERMS_VERSION: "v1",
      LEGAL_PRIVACY_VERSION: "placeholder",
    });
    expect(gate.ready).toBe(false);
    if (!gate.ready) {
      expect(gate.reasonCodes).toContain("legal_placeholder_rejected");
    }
  });

  it("8. missing production persistence fails closed", () => {
    const persistence = evaluateProductionPersistenceGate({});
    expect(persistence.available).toBe(false);
    expect(persistence.memoryAdapterIsProduction).toBe(false);
    expect(persistence.migrationStatus).toBe("not_authorized");
  });

  it("9. client-provided ownership IDs cannot grant access", () => {
    const eligibility = evaluatePrivateProfileEligibility({
      ageBand: "ages_18_plus",
      activeController: "adult_athlete",
      guardianRelationship: null,
      privateStorageConsent: {
        id: "g1",
        familyAccountId: null,
        subjectMembershipId: "m1",
        scope: "private_profile_storage",
        status: "active",
        legalDocuments: [],
        acceptedEventId: "e1",
        revokedEventId: null,
        updatedAt: new Date().toISOString(),
      },
      deletionHold: false,
      revocationHold: false,
      accessPaused: false,
      clientSuppliedAuthorizationIds: {
        guardianId: "client-guardian",
        athleteId: "client-athlete",
        familyId: "client-family",
        role: "guardian",
        consentStatus: "active",
        ownershipStatus: "owner",
      },
      env: LEGAL_READY_ENV,
    });
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.reasonCodes).toContain("client_supplied_ids_rejected");
    expect(rejectClientConsentProof({ clientConsentAccepted: true }).ok).toBe(false);
  });

  it("10. a minor cannot publish or share a profile", () => {
    expect(minorMayPublishOrShare()).toBe(false);
    for (const capability of MINOR_FORBIDDEN_CAPABILITIES) {
      expect(partyMayEventually("minor_athlete", capability)).toBe(false);
    }
    const share = authorizeSharing({
      scope: "public_profile",
      ageBand: "ages_13_17",
    });
    expect(share.allowed).toBe(false);
  });

  it("11. coach, recruiter, public, and sponsor sharing remain disabled", () => {
    expect(isPublicAthleteProfilesEnabled({})).toBe(false);
    expect(isSponsorDiscoveryEnabled({})).toBe(false);
    for (const scope of [
      "coach_disclosure",
      "recruiter_disclosure",
      "public_profile",
      "sponsor_discovery",
    ] as const) {
      expect(
        authorizeSharing({ scope, ageBand: "ages_18_plus" }).allowed,
      ).toBe(false);
    }
  });

  it("12. consent scopes are separate and unbundled", () => {
    expect(isConsentScopeEnabledForPhase("private_profile_storage")).toBe(true);
    expect(isConsentScopeEnabledForPhase("marketing_communications")).toBe(false);
    expect(isModelTrainingAllowed()).toBe(false);
    expect(
      assertScopeNotBundled([
        "private_profile_storage",
        "marketing_communications",
      ]).ok,
    ).toBe(false);
    expect(disabledScopes().length).toBeGreaterThan(0);
  });

  it("13. consent events are immutable", () => {
    const event = createConsentEvent({
      familyAccountId: "f1",
      actorPartyId: "a1",
      subjectMembershipId: "m1",
      scope: "private_profile_storage",
      eventType: "accepted",
      legalDocuments: [],
      id: "evt-1",
    });
    const mutated = { ...event, eventType: "revoked" as const };
    const check = assertConsentEventImmutable(event, mutated);
    expect(check.ok).toBe(false);
  });

  it("14. revocation immediately removes eligibility", async () => {
    const repo = createMemoryGuardianAccountRepository();
    const shell = await createFamilyShell({
      repo,
      authSubjectId: "clerk_guardian",
      emailControlVerified: true,
      env: { GUARDIAN_ACCOUNTS_ENABLED: "true" },
    });
    expect(shell.ok).toBe(true);
    if (!shell.ok) return;

    const attested = await attestGuardianRelationship({
      repo,
      familyAccountId: shell.family.id,
      guardianPartyId: shell.guardian.id,
      env: { GUARDIAN_ACCOUNTS_ENABLED: "true" },
    });
    expect(attested.ok).toBe(true);
    if (!attested.ok) return;

    const acceptEvent = createConsentEvent({
      familyAccountId: shell.family.id,
      actorPartyId: shell.guardian.id,
      subjectMembershipId: attested.membership.id,
      scope: "private_profile_storage",
      eventType: "accepted",
      legalDocuments: [],
    });
    await repo.appendConsentEvent(acceptEvent);

    const revokeEvent = createConsentEvent({
      familyAccountId: shell.family.id,
      actorPartyId: shell.guardian.id,
      subjectMembershipId: attested.membership.id,
      scope: "private_profile_storage",
      eventType: "revoked",
      legalDocuments: [],
      previousEventId: acceptEvent.id,
      reasonCode: "guardian_revoked",
    });
    await repo.appendConsentEvent(revokeEvent);

    const grant = deriveConsentGrantFromLedger({
      events: await repo.listConsentEventsForMembership(attested.membership.id),
      familyAccountId: shell.family.id,
      subjectMembershipId: attested.membership.id,
      scope: "private_profile_storage",
    });
    expect(grant.status).toBe("revoked");

    const eligibility = evaluatePrivateProfileEligibility({
      ageBand: "ages_13_17",
      activeController: "guardian",
      guardianRelationship: attested.relationship,
      privateStorageConsent: grant,
      deletionHold: false,
      revocationHold: true,
      accessPaused: false,
      env: LEGAL_READY_ENV,
    });
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.reasonCodes).toContain("revocation_hold");
    expect(revocationCreatesEligibilityHold("revoke_approval", "completed")).toBe(
      true,
    );
  });

  it("15. deletion requests have an explicit lifecycle", () => {
    const request = createPrivacyRequest({
      familyAccountId: "f1",
      requesterPartyId: "g1",
      subjectMembershipId: "m1",
      requestType: "deletion",
    });
    expect(request.previewOnly).toBe(true);
    expect(request.status).toBe("requested");
    const approved = transitionPrivacyRequest(request, "approved");
    expect(approved.ok).toBe(true);
    if (!approved.ok) return;
    const processing = transitionPrivacyRequest(approved.request, "processing");
    expect(processing.ok).toBe(true);
    if (!processing.ok) return;
    const completed = transitionPrivacyRequest(processing.request, "completed");
    expect(completed.ok).toBe(true);
    expect(deletionCreatesEligibilityHold("deletion", "processing")).toBe(true);
    const cancelled = cancelPrivacyRequest(
      createPrivacyRequest({
        familyAccountId: null,
        requesterPartyId: "a1",
        subjectMembershipId: "m2",
        requestType: "correction",
      }),
    );
    expect(cancelled.ok).toBe(true);
  });

  it("16. adult transition cannot occur automatically", () => {
    const blocked = attemptAutomaticAdultTransition({
      claimedAgeYears: 18,
      birthDate: "2000-01-01",
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.status).toBe("blocked");
    expect(wouldOrphanMinorProfile({ ageBand: "ages_13_17", removeGuardianControl: true })).toBe(
      true,
    );
    const transition = createOwnershipTransitionRequest({
      familyAccountId: "f1",
      athleteMembershipId: "m1",
      initiatedByPartyId: "g1",
    });
    const complete = advanceOwnershipTransition(transition, "complete_transfer");
    expect(complete.ok).toBe(false);
  });

  it("17. invitation tokens expire and are single-use", () => {
    const issued = issueGuardianInvitation({
      familyAccountId: "f1",
      issuedByPartyId: "g1",
      athleteMembershipId: "m1",
      deliveryIdempotencyKey: "idem-1",
      now: new Date("2026-01-01T00:00:00.000Z"),
      ttlMs: 1000,
    });
    expect(issued.invitation.tokenHash).toBe(hashInvitationToken(issued.rawToken));
    expect(JSON.stringify(issued.invitation)).not.toContain(issued.rawToken);

    const expired = evaluateInvitationConsumption({
      invitation: issued.invitation,
      rawToken: issued.rawToken,
      now: new Date("2026-01-01T00:00:02.000Z"),
      env: { GUARDIAN_INVITES_ENABLED: "true" },
    });
    expect(expired.ok).toBe(false);
    if (!expired.ok) expect(expired.reason).toBe("expired");

    const open = issueGuardianInvitation({
      familyAccountId: "f1",
      issuedByPartyId: "g1",
      athleteMembershipId: "m1",
      deliveryIdempotencyKey: "idem-2",
    });
    const first = evaluateInvitationConsumption({
      invitation: open.invitation,
      rawToken: open.rawToken,
      env: { GUARDIAN_INVITES_ENABLED: "true" },
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = evaluateInvitationConsumption({
      invitation: first.invitation,
      rawToken: open.rawToken,
      env: { GUARDIAN_INVITES_ENABLED: "true" },
    });
    expect(second.ok).toBe(false);
    if (!second.ok) expect(second.reason).toBe("already_used");
  });

  it("18. tokens and athlete data are absent from logs", async () => {
    const token = generateInvitationToken();
    const delivery = createDisabledInvitationDelivery({
      env: { GUARDIAN_INVITES_ENABLED: "false" },
    });
    const result = await delivery.send({
      recipientHandle: "handle-1",
      idempotencyKey: "k1",
      rawToken: token,
    });
    const safe = JSON.stringify(toSafeDeliveryLog(result));
    expect(safe).not.toContain(token);
    expect(assertNoSensitiveLogContent(safe).ok).toBe(true);

    const redacted = redactGuardianMetadata({
      rawToken: token,
      email: "parent@example.com",
      athleteName: "Secret Athlete",
      reason: "invite_preview",
    });
    expect(redacted.rawToken).toBe("[redacted]");
    expect(redacted.email).toBe("[redacted]");
    expect(redacted.athleteName).toBe("[redacted]");
    expect(redacted.reason).toBe("invite_preview");
  });

  it("19. athlete data is absent from URLs and analytics", () => {
    expect(urlContainsAthleteData("/account/readiness")).toBe(false);
    expect(
      urlContainsAthleteData("/account/readiness?athleteId=abc&email=a@b.com"),
    ).toBe(true);
    const page = read("src/app/account/readiness/page.tsx");
    expect(page).not.toMatch(/searchParams.*(athlete|guardian|family|email|school)/i);
    const subject = buildInvitationEmailSubject();
    expect(invitationSubjectContainsAthleteData(subject)).toBe(false);
  });

  it("20. feature flags default to false", () => {
    const flags = readGuardianAccountFlags({});
    for (const key of GUARDIAN_ACCOUNT_FLAG_KEYS) {
      expect(flags[key], key).toBe(false);
    }
    expect(isPrivateProfileSavingEnabled({})).toBe(false);
    expect(isPrivateProfileSavingEnabled({ PRIVATE_PROFILE_SAVING_ENABLED: "TRUE" })).toBe(
      false,
    );
    expect(isPrivateProfileSavingEnabled({ PRIVATE_PROFILE_SAVING_ENABLED: "true" })).toBe(
      true,
    );
  });

  it("21. public session-only intake still works signed out", () => {
    __resetSessionAthleteForTests();
    const snap = commitSessionIntake(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(snap.matching?.targets.length).toBeGreaterThan(0);
    expect(getSessionSnapshot().snapshotId).toBe(snap.snapshotId);
    clearSessionAthlete();
    expect(getSessionSnapshot().intake).toBeNull();
  });

  it("22. Recruiting Board still returns the accepted TX hard-filter fixture", () => {
    const snap = buildSessionSnapshot(DOCUMENTED_INTAKE_FIXTURE, {
      calculatedAt: "2026-08-08T00:00:00.000Z",
    });
    expect(PUBLIC_COLLEGE_OPPORTUNITIES.length).toBe(170);
    expect(snap.matching?.totalMatches).toBeGreaterThan(0);
    expect(snap.matching?.targets.length).toBe(
      Math.min(PUBLIC_PREVIEW_TARGET_LIMIT, snap.matching?.totalMatches ?? 0),
    );
    expect(snap.matching?.targets.every((row) => row.matchedOnState)).toBe(true);
    expect(snap.matching?.targets.length).toBeLessThanOrEqual(
      PUBLIC_PREVIEW_TARGET_LIMIT,
    );
  });

  it("23. Command Center session state still clears on refresh/reset", () => {
    __resetSessionAthleteForTests();
    commitSessionIntake(DOCUMENTED_INTAKE_FIXTURE);
    clearSessionAthlete();
    expect(getSessionSnapshot().intake).toBeNull();
    expect(getSessionSnapshot().matching).toBeNull();
  });

  it("24. protected dashboard routes remain protected", () => {
    const middleware = read("src/middleware.ts");
    expect(middleware).toContain('"/dashboard"');
    expect(middleware).toContain("auth.protect");
    expect(middleware).not.toContain("/account/readiness");
  });

  it("25. no production database write occurs", async () => {
    const prod = createUnavailableProductionRepository();
    await expect(prod.createFamilyAccount({
      id: "f",
      createdByPartyId: "g",
      status: "active",
      createdAt: new Date().toISOString(),
    })).rejects.toThrow(/persistence is unavailable/i);

    const memory = createMemoryGuardianAccountRepository();
    expect(memory.kind).toBe("memory");
    const shell = await createFamilyShell({
      repo: memory,
      authSubjectId: "sub",
      emailControlVerified: true,
      env: { GUARDIAN_ACCOUNTS_ENABLED: "true" },
    });
    expect(shell.ok).toBe(true);
  });

  it("26. no migration is applied", () => {
    const journal = read("src/db/migrations/meta/_journal.json");
    expect(journal).not.toMatch(/guardian_controlled_account|family_accounts_foundation/i);
    const docs = read("docs/legal/guardian-controlled-account-review.md");
    expect(docs).toContain("Do not create or apply ORM migration files in this phase");
    expect(docs).toContain("ENGINEERING REVIEW DRAFT — NOT LEGAL ADVICE");
  });

  it("27. mobile layouts have no horizontal overflow helpers on readiness page", () => {
    const page = read("src/app/account/readiness/page.tsx");
    const panel = read("src/components/account/AccountReadinessPanel.tsx");
    expect(page).toContain("max-w-3xl");
    expect(panel).toContain("flex-wrap");
  });

  it("28. accessibility structure is present on readiness surfaces", () => {
    const chooser = read("src/components/account/AgeBandChooser.tsx");
    const panel = read("src/components/account/AccountReadinessPanel.tsx");
    expect(chooser).toContain('aria-labelledby="age-band-heading"');
    expect(chooser).toContain("<fieldset");
    expect(chooser).toContain("<legend");
    expect(chooser).toContain('role="status"');
    expect(panel).toContain('aria-labelledby="readiness-heading"');
  });

  it("29. existing private-saving defaults are not weakened", () => {
    expect(isPrivateOnboardingLegalAllowed({ NODE_ENV: "production" })).toBe(false);
    expect(isPrivateProfileSavingEnabled({})).toBe(false);
    const write = authorizePrivateProfileWrite({
      eligibility: {
        eligible: false,
        reasonCodes: ["feature_flag_disabled"],
        missingRequirements: [],
        blockingFeatureFlags: ["PRIVATE_PROFILE_SAVING_ENABLED"],
        activeController: "none",
        consentStatus: "none",
        legalDocumentStatus: "pending_legal_approval",
        migrationStatus: "not_authorized",
        assuranceStatus: ["identity_assurance_not_configured"],
      },
    });
    expect(write.allowed).toBe(false);
  });

  it("30. every unavailable state provides a legitimate recovery explanation", () => {
    const under = resolveAgeBandEntry("under_13");
    const minor = resolveAgeBandEntry("ages_13_17");
    const adult = resolveAgeBandEntry("ages_18_plus");
    expect(under.recovery.length).toBeGreaterThan(20);
    expect(minor.recovery.length).toBeGreaterThan(20);
    expect(adult.recovery.length).toBeGreaterThan(20);

    const invite = authorizeInvitationIssue({});
    const outreach = authorizeAutomatedOutreach({});
    const nil = authorizeNilExecution({});
    expect(invite.allowed).toBe(false);
    expect(outreach.allowed).toBe(false);
    expect(nil.allowed).toBe(false);
    if (!invite.allowed) expect(invite.recovery.length).toBeGreaterThan(10);
    if (!outreach.allowed) expect(outreach.recovery.length).toBeGreaterThan(10);
    if (!nil.allowed) expect(nil.recovery.length).toBeGreaterThan(10);

    const view = buildAccountReadinessView({
      ageBand: null,
      activeController: "none",
    });
    expect(view.privateSavingEligibility.label).toBe("Disabled");
    expect(view.sharingStatus.label).toBe("Disabled");
    expect(view.remainingRequirements.length).toBeGreaterThan(0);
    expect(view.legalDocumentReadiness.label).toBe("Pending approved policy documents");
    expect(SUPPORT_ACCESS_POLICY.supportImpersonationEnabled).toBe(false);
  });

  it("guardian invite delivery stays disabled and idempotent-safe", async () => {
    const delivery = createDisabledInvitationDelivery({
      env: { GUARDIAN_INVITES_ENABLED: "true" },
      sentKeys: new Set(),
    });
    // Flag true but RESEND missing → fail closed, no silent mock send.
    const result = await delivery.send({
      recipientHandle: "h",
      idempotencyKey: "idem",
      rawToken: "secret-token",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("missing_provider");
  });

  it("family onboarding records approval only when legal gate is ready", async () => {
    const repo = createMemoryGuardianAccountRepository();
    const shell = await createFamilyShell({
      repo,
      authSubjectId: "g",
      emailControlVerified: true,
      env: { GUARDIAN_ACCOUNTS_ENABLED: "true" },
    });
    if (!shell.ok) throw new Error("shell");
    const attested = await attestGuardianRelationship({
      repo,
      familyAccountId: shell.family.id,
      guardianPartyId: shell.guardian.id,
      env: { GUARDIAN_ACCOUNTS_ENABLED: "true" },
    });
    if (!attested.ok) throw new Error("attest");

    const blocked = await recordGuardianStorageApproval({
      repo,
      familyAccountId: shell.family.id,
      guardianPartyId: shell.guardian.id,
      membershipId: attested.membership.id,
      env: {},
    });
    expect(blocked.ok).toBe(false);

    const approved = await recordGuardianStorageApproval({
      repo,
      familyAccountId: shell.family.id,
      guardianPartyId: shell.guardian.id,
      membershipId: attested.membership.id,
      env: LEGAL_READY_ENV,
    });
    expect(approved.ok).toBe(true);

    const inviteBlocked = await issueMinorInvitation({
      repo,
      familyAccountId: shell.family.id,
      guardianPartyId: shell.guardian.id,
      membershipId: attested.membership.id,
      deliveryIdempotencyKey: "invite-1",
      recipientHandle: "handle",
      env: { GUARDIAN_INVITES_ENABLED: "false" },
    });
    expect(inviteBlocked.ok).toBe(false);

    const acceptBlocked = await acceptMinorInvitation({
      repo,
      rawToken: "nope",
      athleteAuthSubjectId: "athlete",
      env: { GUARDIAN_INVITES_ENABLED: "false" },
    });
    expect(acceptBlocked.ok).toBe(false);
  });
});
