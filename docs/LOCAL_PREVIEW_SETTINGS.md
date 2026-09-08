# Save preview settings locally

Run these commands in a local terminal opened on this checkout:

```
npm run preview:env:save
npm run preview:env:status
npm run preview:env:verify
```

The save command prompts for values with input hidden. Paste the value only,
not `NAME=value`. Press Enter to keep a saved value or skip a missing one.
Ctrl+C cancels before files are written. A second run updates only values you
enter. Existing variables are preserved; the files are rewritten as quoted
dotenv assignments. Do not put credential values in command arguments or chat.

Settings are saved to repository-root `.env.preview.local` and
`e2e/.env.clerk.testing.local`. Shared database/public-key settings are written
to both files. `CLERK_SECRET_KEY` goes in the testing file, not the preview
build file. The command checks that both targets are untracked and ignored,
stages both writes, reads them back, and restores prior files on a recoverable
replacement failure. Files use mode 0600 where supported. File locking or
permission errors produce a failed save rather than a success message.

The status command reads the files from disk and prints names/presence only.
It also points out a `.txt` extension mistake. It does not test whether keys
are valid. `preview:env:verify` checks the five required Clerk public settings;
deployment and authenticated acceptance still have their existing gates.

Enter `confirmed_non_production` for `PREVIEW_DATABASE_ASSERTION` only after
verifying the actual database/branch is separate from production. Saving a
value does not make that assertion true, create test accounts, or seed data.

For a Cloud Agent that already receives values through secure environment
settings, import the supported values without displaying them:

```
npm run preview:env:save -- --from-env
```

Local saved preview values take precedence over stale shell exports. Saved
test credentials/target settings also take precedence; explicit runtime
acceptance requirements keep their precedence. To use newly rotated injected
credentials, import them again with `--from-env` or update through the prompt.
Preview commands can use an already configured process environment when the
local preview file is absent. They still validate the required settings.

These files persist on the computer or VM where the command runs. Git does not
transfer them, and replacing a Cloud Agent VM does not transfer local files.
Keep the original values in your secure secret store for that case. This
command does not install Worker runtime secrets or deploy anything. Continue
with the existing preview setup/deploy and required acceptance steps afterward.

Rotate the previously reported exposed Cloudflare token before saving its
replacement; this command does not rotate a token or prove its revocation.
