# Athlete Houze Worker release

The workflow `Deploy Athlete Houze production` (`.github/workflows/deploy-production.yml`) is the only production path. It runs from `main` on manual dispatch. This file is a procedure, not an approval.

## Inputs

| Input | Rule |
| --- | --- |
| `approved_release_sha` | Required. The full 40-character `main` commit the founder approved. The run stops if `main` is at any other commit, before checkout and again after `npm ci`. |
| `promote` | `false` uploads and smokes a Worker version without traffic. `true` also moves traffic after the smoke. |
| `confirmed_rollback_version_id` | Required when `promote` is `true`. The live version printed by the staging run. Promotion stops if production is on any other version, if traffic is split, or if Cloudflare cannot be read. |

There is no hard-coded fallback rollback version. If the live deployment cannot be read, the run stops and traffic stays where it is.

## Procedure

1. Stage. Records the live version (read-only) and uploads a version without traffic.

   ```bash
   gh workflow run deploy-production.yml -R Rexfordd2/athlete-houze --ref main \
     -f approved_release_sha=<main sha> -f promote=false
   ```

   The log must show `Checked-out commit <main sha> is the approved release.`, `Live production Worker version <id> (athlete-houze, 100% of traffic)`, `Uploaded Worker version <new id>`, and `No error 1101. Production traffic was not changed.`

2. The founder approves the same `<main sha>` and the `<id>` from step 1.

3. Promote.

   ```bash
   gh workflow run deploy-production.yml -R Rexfordd2/athlete-houze --ref main \
     -f approved_release_sha=<main sha> -f promote=true -f confirmed_rollback_version_id=<id>
   ```

   The run uploads and smokes a fresh version of the same commit, re-reads the live version immediately before `wrangler versions deploy`, then smokes `https://athletehouze.com`. If that smoke fails it redeploys `<id>`.

## Manual rollback

```bash
npx wrangler versions deploy --name athlete-houze --version-id <id> --percentage 100 --yes
```

## Checking the live version without Cloudflare access

Each Worker version has a preview URL, `https://<first 8 of version id>-athlete-houze.athlete-houze.workers.dev`. Next.js embeds a per-build id in every page (`"b":"<build id>"` in the RSC payload). Two uploads of the same commit have different build ids, so matching the build id on `https://athletehouze.com` to a version preview URL identifies the live version. This is evidence, not authority: the workflow still reads `wrangler deployments status` before promotion.
