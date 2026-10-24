# Secrets version 21 source handoff

This handoff is documentation and a patch only. It does not deploy any app or modify the release branches.

Existing Sites project: appgprj_6a91af84ef808191a28ec15d3792b328
Saved version: 21
Target source SHA: b715418f158082075260707f5fad2c021a0ebdb7
Patch baseline: e28ac496fe02e9cf9e487c3e5ccea802d05d0281
Patch SHA-256: b4a093364c5af126f23ae8e0b81a219774950c19d08163edb3868741afaf696c

## Retrieve the patch from the existing Houze repository

```sh
git fetch origin codex/secrets-v21-handoff-20261023
git show origin/codex/secrets-v21-handoff-20261023:docs/release-handoffs/secrets-v21/secrets-version-21.patch > /tmp/secrets-version-21.patch
sha256sum /tmp/secrets-version-21.patch
```

Apply inside the Secrets checkout at the exact baseline, on an isolated branch. Check the current HEAD and working tree first; do not reset unrelated work. Do not apply again if the change is already present.

```sh
git apply --check /tmp/secrets-version-21.patch
git apply /tmp/secrets-version-21.patch
```

If no Secrets checkout is available, use the complete source export supplied in the ChatGPT handoff. Do not create another Secrets app. A Git bundle can be cloned locally without a Sites credential; verify its HEAD is the target SHA. A source ZIP contains the tracked tree, not Git history.

Read docs/houze-learning-release.md in the resulting Secrets source. The export was recovered from the source repository and the patch was verified by applying it to a temporary Git index at the baseline and comparing the resulting tree with the target tree. Version 21 was rechecked in Sites and has no deployment.

The reported 108 passing Secrets tests belong to the prior saved candidate validation. Tests were not rerun during this export-only handoff. They are not deployed sender certification.

## Corrections to the release plan

1. **Vanta roles belong to Supabase Auth.** At PR24 head fc81fbef0c91c355e3553d732f6170f3f89dc618, src/lib/auth/session-role.ts explicitly accepts user_metadata.role, including admin. Its tests currently approve that fallback. Clerk metadata edits will not repair this Supabase path. Review and integrate the existing trusted-role work in Vanta PR17, then validate the combined candidate. Reconcile legacy accounts individually from independently verified authorization; never bulk-promote editable role claims. Audit every route/action/RLS path, invitation and sign-up stamping, and session refresh/revocation behavior.

2. **Houze hydration is not yet established as a product fix.** Commit 4778a301a106286cc1df696bca807687d7e65ff0 changes only e2e/p3-qa/journeys.spec.ts to refill textareas in a retry loop. SupportCheckInPanel still renders enabled controlled inputs before hydration. Reproduce under delayed JavaScript/slow CPU and determine whether normal customer input can be lost. If so, fix input readiness or preservation and add a regression that does not repeatedly rewrite lost text. Run the entire 14-journey suite on the final exact candidate deployment.

3. **PGlite proof is useful but limited.** Local role and SQL checks do not certify the deployed GoTrue/PostgREST/RLS path. Run the actual source applications against an isolated Supabase environment before applying production sender migrations.

4. **Release order:** verify compatible receiver and database migrations; configure distinct production HMAC and sender/recovery credentials using secure settings; deploy source candidates with sharing disabled; verify signed scheduler invocation and outage recovery; then enable a limited consented rollout. A cron declaration or green CI is not delivery evidence.

5. Make Vanta and GameSpeed candidate previews accessible through project-scoped approved access. Do not disable protection globally or assume the Houze bypass works for another project. Request the physical-camera recording only when the deployed Vanta flow is reachable.

6. Review the Render service's configured repository, branch and root directory, rebuild the existing service from the intended commit, and require the runtime SHA to match deployment evidence. An environment variable containing an arbitrary SHA is not proof of the running image.

Production domains, live databases, secrets, and account roles were not changed by this handoff.
