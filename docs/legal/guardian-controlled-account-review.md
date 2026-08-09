# Guardian-controlled account review

```text
ENGINEERING REVIEW DRAFT — NOT LEGAL ADVICE
```

Prepared for counsel and migration review. Contains no secrets and no real athlete information.

## Selected age boundary

| Band | Product rule |
|------|----------------|
| Under 13 | Blocked from saved-account creation and private data collection |
| Ages 13–17 | Guardian-controlled family account required before any athlete information is written to persistent storage |
| Ages 18+ | Self-controlled adult athlete account |

```text
Product model selected: YES
Counsel approval: NOT YET
Production migration authorization: NO
Production private saving activation: NO
```

## Data inventory (eventual private storage)

| Field / record | Purpose | Collected in this phase? |
|----------------|---------|--------------------------|
| Account party opaque ID | Identify authenticated parties without public PII URLs | Test/memory only |
| Family account opaque ID | Group guardian ↔ minor memberships | Test/memory only |
| Guardian relationship attestation timestamp | Record self-attested guardian relationship (not legal identity proof) | Test/memory only |
| Athlete membership age band | Route under-13 / minor / adult flows | Session UI choice only |
| Consent ledger events | Immutable private-storage approval history | Test/memory only |
| Legal document references (id, version, hash, effective date) | Gate private storage on counsel-approved docs | Config/env only |
| Privacy requests (export/correction/deletion/revoke/pause) | Auditable DSAR-style lifecycle | Preview states only |
| Ownership transition records | Adult control handoff workflow | Preview / blocked |
| Invitation token hash | Single-use minor invite acceptance | Test/memory only |
| Full date of birth | Not collected | No |
| Home address / medical / transcripts / cloud video | Out of scope | No |
| Precise geolocation | Out of scope | No |

## Roles and permissions

### Guardian (eventual)

Create family account; invite minor; review data categories; approve/reject private storage; view/edit permitted fields; revoke; request export/correction/deletion; initiate adult transition.

### Minor athlete 13–17 (eventual)

Accept invitation; view own profile; edit athlete-controlled fields; request guardian review; request correction/deletion.

May **not**: create independently controlled saved profile; remove controlling guardian; approve public disclosure; publish; share with recruiters/coaches/sponsors; activate automated outreach; execute NIL deals; fabricate consent records.

### Adult athlete (eventual)

Self-control private profile, privacy choices, correction, export, deletion — after legal/migration/activation gates.

### Operator / admin

No unrestricted administrator access. Future support access must be least privilege, explicitly authorized, time bounded, reason coded, audited, and revocable. Impersonation and break-glass remain disabled.

## Consent scopes

| Scope | This phase |
|-------|------------|
| `private_profile_storage` | Only scope that may be considered |
| `coach_disclosure` | Disabled |
| `recruiter_disclosure` | Disabled |
| `public_profile` | Disabled |
| `sponsor_discovery` | Disabled |
| `marketing_communications` | Disabled / unbundled |
| `research_or_model_training` | Disabled — athlete data not used for model training |

Storage approval is separate from marketing consent and from any future public/third-party disclosure.

## Guardian-assurance limitation

Email verification establishes control of an email address only.

Honest labels:

- Email control verified
- Guardian relationship attested
- Guardian approval recorded
- Identity assurance not configured

Do **not** label guardians “identity verified” or “legally verified” unless an approved assurance provider performs that verification. Assurance provider: **NOT SELECTED**.

## Retention / deletion questions for counsel

1. What retention window applies to backups after a deletion request completes?
2. Which security audit / consent ledger rows must survive deletion of athlete profile content?
3. What identity re-check is required before export or deletion approval?
4. How should partially denied DSAR responses be documented to families?
5. Is indefinite retention prohibited in writing for private athlete profile content?

Engineering posture: deletion is an auditable lifecycle; immediate erasure is not promised; silent erasure of security evidence is forbidden; export unavailable until re-authentication policy exists.

## Adult-transition questions for counsel

1. What age-assurance method is required before adult ownership transfer?
2. Who may initiate (guardian, athlete, or either)?
3. How are disputes handled if guardian and athlete disagree?
4. When does guardian access become optional vs revoked?
5. Confirm the system must never orphan a minor profile or auto-transfer from an unstored birthdate.

Engineering posture: automatic transfer blocked; completion disabled until counsel configuration exists.

## Proposed entities and relationships

```text
FamilyAccount
  → AccountParty (guardian+)
  → AthleteMembership (minor+)
      → GuardianRelationship (active ≥ 1)
      → ConsentGrant/ConsentEvent (private_profile_storage)
      → PrivacyRequest*
      → OwnershipTransition?

Adult path:
AccountParty (adult_athlete) → AthleteMembership (self_controlled)
```

Supporting: `LegalDocumentReference`, `SecurityAuditEvent`, `GuardianInvitation` (hashed token).

## Proposed migration outline (NOT AUTHORIZED)

1. Additive tables for family accounts, memberships, relationships, consent events, invitations, privacy requests, ownership transitions, security audits.
2. No destructive changes to existing recruiting-board, session, or ownership tables.
3. Preview validation on disposable DB only.
4. Production apply only after counsel approval + security review + explicit migration authorization.
5. Feature flags remain false until a separate activation checklist completes.

**Do not create or apply ORM migration files in this phase.**

## Feature flags (fail closed)

```text
GUARDIAN_ACCOUNTS_ENABLED=false
PRIVATE_PROFILE_SAVING_ENABLED=false
GUARDIAN_INVITES_ENABLED=false
PROFILE_UPLOADS_ENABLED=false
COACH_SHARING_ENABLED=false
RECRUITER_SHARING_ENABLED=false
PUBLIC_ATHLETE_PROFILES_ENABLED=false
SPONSOR_DISCOVERY_ENABLED=false
AUTOMATED_OUTREACH_ENABLED=false
NIL_DEAL_EXECUTION_ENABLED=false
```

Also required before activation:

```text
GUARDIAN_ACCOUNT_MIGRATION_AUTHORIZED=true
GUARDIAN_ACCOUNT_PRODUCTION_PERSISTENCE_READY=true
```

plus counsel-approved legal document IDs, versions, content hashes, effective date, and `LEGAL_COUNSEL_APPROVAL_STATUS=approved`.

## Production activation checklist

- [ ] Counsel-approved Terms, Privacy, and guardian-approval documents loaded (non-placeholder versions + hashes)
- [ ] Guardian assurance method selected and implemented
- [ ] Retention / deletion / export re-auth policy written
- [ ] Security review complete
- [ ] Production migrations authorized and applied
- [ ] `PRIVATE_PROFILE_SAVING_ENABLED=true` explicitly set
- [ ] Sharing flags remain false unless separately approved
- [ ] Automated outreach remains false
- [ ] Live verification that public session flows still work signed out

## Unresolved legal decisions

1. Final Terms / Privacy / parental consent language and versions
2. Guardian identity-assurance provider and level of assurance
3. Retention schedule and backup erasure commitments
4. Export identity / re-authentication requirements
5. Adult transition dispute process
6. Whether any operator support-access design is permitted at all

## Status labels retained by engineering

```text
13+ guardian-controlled product model: SELECTED
Under-13 saved accounts: BLOCKED
Private athlete saving: BLOCKED
Guardian verification provider: NOT SELECTED
Legal documents: NOT APPROVED
Production migrations: NOT AUTHORIZED
Public/recruiter/coach/sponsor sharing: DISABLED
Automated outreach: DISABLED
Enterprise NIL execution: NOT ACTIVATED
Athlete Houze full platform complete: NO
```
