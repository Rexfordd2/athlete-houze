<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Cursor Cloud specific instructions

- Public MVP routes (`/`, `/football`, `/demo`, `/api/healthz`) run without `DATABASE_URL` and without Clerk keys. Anonymous recruiting-board sessions fall back to local JSON under `.data`. Dashboard and signed-in recruiting builds need Postgres (`DATABASE_URL`) and Clerk (`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` plus `CLERK_SECRET_KEY`).
- Local recruiting-engine mode shells out to the command `python` (not `python3`) inside `tools/football-contact-engine`. Cloud Agent install links `/usr/local/bin/python` to `python3` and installs `tools/football-contact-engine/requirements.txt` into the user site. Anonymous `/football` game plans use the in-process public catalog and do not need that engine.
- Dev server: `npm run dev` listens on `0.0.0.0:3000`. Open `http://localhost:3000`. Next.js blocks dev resources for the host `127.0.0.1`, so the page renders but client interactions do not run there.
- Quality gates from the repo root: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`.
