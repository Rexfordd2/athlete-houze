# Athlete Houze Founder Approval and Activation Record

## Current status

APPROVED BY FOUNDER FOR PUBLICATION AND PRODUCTION USE.

The Privacy Policy and Terms of Use were explicitly approved by Rexford Demazeliere II, Founder and operator of Athlete Houze, on September 5, 2026 at `2026-09-05T05:14:19Z`. They are not represented as reviewed or approved by an attorney.

Approved policy metadata:

- Privacy version: `privacy-2026-09-05`
- Terms version: `terms-2026-09-05`
- Effective date: `2026-09-05T00:00:00Z`
- Approved at: `2026-09-05T05:14:19Z`
- Approved by: `Rexford Demazeliere II, Founder`
- Approval basis: `founder_operator`; no claim of counsel approval
- Privacy SHA-256: `28990c8848f89a6778ad284018ca7b60dba667107ed6e4ac53d22298df418598`
- Terms SHA-256: `d1bfa4c6ee2847820f379df7ef009a22de3e0bb2ccd5bd3d80a25aa53acc2ae2`

## Founder approval statement

The founder provided the following explicit approval:

> I, Rexford Demazeliere II, Founder and operator of Athlete Houze, approve the exact contents of `privacy-policy.candidate.txt` version `privacy-2026-09-05` and `terms-of-use.candidate.txt` version `terms-2026-09-05` for publication and production use. I understand that these documents have not been approved by legal counsel, and I authorize the application to record the approval basis truthfully as founder/operator approval.

Approval must not be inferred from silence, download, or general authorization to prepare documents. Any text change after approval requires new hashes and a new approval record. A material change should use new document versions and require renewed acceptance when appropriate.

## Engineering requirement change

The application must stop describing the gate as `counsel-approved` when only founder approval exists. The internal and user-facing language should be `operator-approved legal documents` or `approved policy documents`. The system must record who approved the documents and the approval basis without implying attorney review.

Suggested additional binding:

```dotenv
LEGAL_APPROVAL_BASIS=founder_operator
```

Approved production binding values:

```dotenv
LEGAL_PRIVACY_VERSION=privacy-2026-09-05
LEGAL_TERMS_VERSION=terms-2026-09-05
LEGAL_DOCUMENTS_EFFECTIVE_AT=2026-09-05T00:00:00Z
LEGAL_APPROVED_AT=2026-09-05T05:14:19Z
LEGAL_APPROVED_BY=Rexford Demazeliere II, Founder
LEGAL_APPROVAL_BASIS=founder_operator
LEGAL_PRIVACY_CONTENT_HASH=28990c8848f89a6778ad284018ca7b60dba667107ed6e4ac53d22298df418598
LEGAL_TERMS_CONTENT_HASH=d1bfa4c6ee2847820f379df7ef009a22de3e0bb2ccd5bd3d80a25aa53acc2ae2
```

`AUTHENTICATED_WORKFLOW_READY` must remain `false` until the exact approved bodies are installed, their hashes match, both Clerk QA identities are verified, and the complete live isolation and workflow matrix passes.

## Cursor activation prompt after explicit approval

```text
The founder has explicitly approved the exact candidate files:

- legal_activation/privacy-policy.candidate.txt, version privacy-2026-09-05
- legal_activation/terms-of-use.candidate.txt, version terms-2026-09-05

Approval is founder/operator approval, not counsel approval. Do not represent or log it as attorney or counsel approval.

Implement the following:

1. Preserve the candidate files byte-for-byte as the canonical legal document bodies. Rename or move them into the repository's established production legal source location without changing their UTF-8 content, except for a final filename change that does not alter bytes.
2. Change internal and customer-facing requirements from "counsel-approved" to "operator-approved" or "approved policy documents."
3. Add and validate LEGAL_APPROVAL_BASIS=founder_operator.
4. Record the founder's approval timestamp in UTC and approved-by value exactly as authorized.
5. Render /privacy and /terms from the canonical approved body sources so the served body and hashed canonical body cannot drift.
6. Generate SHA-256 hashes from the exact canonical UTF-8 body bytes using createHash("sha256").update(body, "utf8").digest("hex"). Verify that they exactly equal Privacy `28990c8848f89a6778ad284018ca7b60dba667107ed6e4ac53d22298df418598` and Terms `d1bfa4c6ee2847820f379df7ef009a22de3e0bb2ccd5bd3d80a25aa53acc2ae2`. Stop if either differs. Do not use fixture, empty-string, or pre-render hashes.
7. Set all required LEGAL_* bindings through the production secret mechanism without printing their values.
8. Keep AUTHENTICATED_WORKFLOW_READY=false.
9. Deploy the legal documents and configuration.
10. Verify the live pages display the approved versions and no pending-review, placeholder, or counsel-approved copy remains.
11. Verify health reports legalConfiguration.ready=true and authenticatedWorkflowReady=false.
12. Verify the two configured E2E users resolve to distinct Clerk user IDs without exposing email addresses or credentials.
13. Run the complete live QA matrix for Setup persistence, returning-user routing, Autopilot, Athlete Graph, Intelligence, Recruiting FitMap, mobile navigation, keyboard navigation, cache headers, refresh/back behavior, duplicate prevention, and two-account isolation.
14. Confirm all 900 football programs remain published and do not rerun migrations 0028-0032 or the football import.
15. Only after every live test passes, set AUTHENTICATED_WORKFLOW_READY=true and verify the final production workflow.

If any content, hash, identity, cache, persistence, or isolation check fails, leave or restore AUTHENTICATED_WORKFLOW_READY=false and report the exact failure.
```
