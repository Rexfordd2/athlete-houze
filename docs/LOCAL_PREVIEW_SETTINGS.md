# Save preview settings locally

Open the **Terminal** for the Cursor Cloud Agent running PR #10, or a local
terminal on this checkout. Pasting a command into the agent chat is not the
same as entering values in an interactive terminal. Run:

```
npm run preview:env:save
npm run preview:env:status
npm run preview:env:verify
```

The save command reuses existing local values, imports missing values already
in the process environment, and prompts only for remaining missing or
inconsistent inputs. Input is hidden. Paste the value only, not `NAME=value`.
**Each answer is saved and read back immediately after Enter.** Press Enter
on an empty answer to skip it. Ctrl+C stops the prompt and preserves earlier
saved answers; run the same command to resume without re-entering them.
Existing variables are preserved as quoted dotenv assignments. Do not put
credential values in command arguments or chat.

To intentionally update existing values, including a rotated token, run:

```
npm run preview:env:save -- --edit
```

Edit mode revisits every requested input. Enter retains its existing value.
Unlike a batch confirmation dialog, accepted edits take effect immediately.

Settings are saved to repository-root `.env.preview.local` and
`e2e/.env.clerk.testing.local`. Shared database/public-key settings are written
to both files. `CLERK_SECRET_KEY` goes in the testing file, not the preview
build file. The command checks that both targets are untracked and ignored,
stages both writes, reads them back, and restores prior files on a recoverable
replacement failure. Files use mode 0600 where supported. File locking or
permission errors produce a failed save rather than a success message.

The status command prints the checkout path and, for each requested name,
whether it is **saved to the required local files** and whether it is
**present in this process's environment**. These are separate facts. A saved
value can be used by the project loaders even when a fresh shell lacks the
export. An injected value has not necessarily been saved to disk. The command
reports incomplete local setup and also points out a `.txt` extension mistake.
It does not test whether keys are valid. `preview:env:verify` checks the five required Clerk public settings;
deployment and authenticated acceptance still have their existing gates.

Enter `confirmed_non_production` for `PREVIEW_DATABASE_ASSERTION` only after
verifying the actual database/branch is separate from production. Saving a
value does not make that assertion true, create test accounts, or seed data.

For a Cloud Agent that already receives values through secure environment
settings, import the supported values without displaying them:

```
npm run preview:env:save -- --from-env
```

This explicit import replaces corresponding saved values. If **zero supported
environment values** reach the process, it fails without writing either file;
it never reports that credentials were saved. A partial import reports its
count and remaining missing inputs, rather than claiming setup is complete.

Cursor's **Runtime Secret** and **Environment Variable** types both populate
process environment variables. Runtime Secrets additionally redact output;
keep passwords, database URLs, and service tokens in that type. Changing the
type cannot repair a failed dashboard save or inject a value into a process
that did not receive it. Build Secrets are not available to the running agent.
See [Cursor's secrets documentation](https://cursor.com/docs/cloud-agent/security-network).

If the Cursor Add Secrets dialog fails, the repository cannot repair that
third-party form. Record its exact validation/error message without values.
The interactive Terminal command above writes locally without relying on
Cursor's dashboard save request. It cannot recover values that never arrived.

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
