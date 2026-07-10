# Recruiting Engine — Durable Queue Upgrade Plan

**Status:** Plan only — not implemented.  
**Current queue:** In-memory (`InMemoryJobQueue` in `services/recruiting-engine/src/job-queue.ts`).  
**Scope:** Private pilot may keep the in-memory queue. Public production must not.

This document does **not** change engine behavior, athlete UX, features, or outreach automation. It is the upgrade path for when Athlete Houze moves beyond a single-replica private pilot.

Related: `services/recruiting-engine/README.md`, `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md`, `docs/ENVIRONMENT.md`.

---

## 1. Current in-memory queue behavior

**Private-pilot only.** Acceptable for local development and a single external engine instance. Not acceptable for public production.

| Behavior | Today |
|----------|--------|
| Storage | Process-local `Map` of job records + FIFO `string[]` of job ids |
| Concurrency | One active job (`activeJobId`); next job starts only after the previous finishes |
| Create | `POST /recruiting-engine/jobs` → UUID `job_id`, status `queued` |
| Lifecycle | `queued` → `running` → `completed` \| `failed` |
| Status / result | `GET .../jobs/:jobId` and `.../result` read the in-process map |
| Retries | No automatic re-queue. Failed jobs set `retryable: true` on the public error; the athlete must start a new build (new session + new engine job) |
| App correlation | Main app stores `external_job_id` on the Postgres session (`0014`). The engine request does **not** currently require `session_id` |
| Work files | `RECRUITING_ENGINE_WORK_ROOT` holds CSV scratch; mounting a volume does **not** persist job state |

Boot logs already warn that the queue is in-memory and not horizontally scalable.

---

## 2. Risks (why public production needs durability)

| Risk | Why it matters |
|------|----------------|
| **Jobs lost on restart** | Process crash, deploy, or host reboot clears the Map and FIFO. In-flight and queued jobs disappear. The app may keep polling a dead `external_job_id` until timeout/failure. |
| **No horizontal scaling** | Each replica has its own queue. A create on replica A is invisible to status polls on replica B (or load-balanced inconsistently). |
| **Duplicate jobs possible** | Without durable idempotency / locking, retries from the app, double-submits, or multi-replica races can start overlapping builds. The Python weekly workflow also writes a shared package output path — concurrent runners are unsafe today. |
| **No retry persistence** | `retryable: true` is advisory only. There is no durable attempt counter, backoff, or reclaim of `running` jobs after a worker death. |

**Hard rule:** Do not run multiple engine replicas until a durable shared queue exists (and output isolation or single-runner semantics for the Python workflow are addressed).

---

## 3. Recommended durable queue options

| Option | Pros | Cons | Fit |
|--------|------|------|-----|
| **Postgres job table** | Same DB Athlete Houze already uses; simple ops; easy to query failed jobs; no new infra for private beta | Polling / `SKIP LOCKED` worker loop; less “queue-native” than Redis | **Best default for private beta → early public** |
| **Redis / BullMQ** | Strong worker semantics, delays, retries, visibility | Extra service to run/monitor; another secret surface | Good if Redis is already in the stack |
| **Managed queue** (Cloudflare Queues, Upstash, Railway/Render worker queue) | Less ops; scales with platform | Vendor coupling; may still need a job-metadata table for status API parity | Consider at public scale if hosting already provides it |

All options must preserve the existing HTTP contract (`create` / `status` / `result`) so the main app and athlete UX stay unchanged.

---

## 4. Recommended choice for Athlete Houze

| Phase | Queue | Rationale |
|-------|--------|-----------|
| **Private pilot** | Keep **in-memory**, **one** engine worker replica | Lowest change; acceptable job-loss risk for a small controlled cohort |
| **Private beta** | **Postgres job table** (same `DATABASE_URL` family or a dedicated engine DB) | Reuses existing Postgres ops; durable status; failed-job monitoring via SQL; no Redis yet |
| **Public launch** | Postgres-backed jobs **plus** a durable worker process with **retry policy** (and optional move to Redis/BullMQ or a managed queue if load requires it) | Survives restarts; supports controlled scale; clear failed-job ops |

**Default recommendation:** Postgres job table for the first durable cut; revisit Redis/managed queues only if worker throughput or multi-region needs outgrow Postgres.

---

## 5. Minimal schema / fields

Target table name (illustrative): `recruiting_engine_jobs`.

| Field | Purpose |
|-------|---------|
| `job_id` | Primary key (UUID); same id returned as `external_job_id` to the app |
| `session_id` | Optional correlation to the app session (nullable until the create path starts sending it) |
| `status` | `queued` \| `running` \| `completed` \| `failed` (match existing contract) |
| `payload_safe_json` | Sanitized intake / request JSON only — no secrets, paths, or forbidden keys |
| `attempts` | Integer attempt count for durable retries |
| `locked_at` | When a worker claimed the job |
| `locked_by` | Worker instance id (hostname / pod id) |
| `created_at` | Insert time |
| `updated_at` | Last mutation |
| `completed_at` | Success terminal time |
| `failed_at` | Failure terminal time |
| `public_error` | Athlete-safe error message / public code payload |
| `internal_error_code` | Operator-only code for logs/metrics (never returned to athletes) |

Additional storage (implementation detail, not athlete-facing):

- Safe package result JSON (or object storage pointer) for `GET .../result`
- Optional `progress_label` for status polling parity

Indexes (minimal): `(status, created_at)`, `(locked_at)` for reclaim, unique `job_id`.

---

## 6. Migration path

```text
Private pilot          Private beta              Public launch
─────────────────      ─────────────────────     ─────────────────────────────
1× engine replica      Postgres job table        Durable worker + retry policy
In-memory queue        Single worker still OK    Reclaim stale locks
App sessions in DB     Status/result from DB     Multi-replica only after
(0013 + 0014)          In-memory removed         shared queue + safe concurrency
```

### Step A — Private pilot (current)

1. Deploy **one** external engine instance.
2. Keep in-memory queue.
3. App: `RECRUITING_ENGINE_MODE=external`, session store `db`, migrations `0013` + `0014`.
4. Monitor manually; accept that restarts drop queued/running jobs.

### Step B — Private beta (first durable cut)

1. Add `recruiting_engine_jobs` (or equivalent) with the fields in §5.
2. Swap `InMemoryJobQueue` behind the same HTTP API — no athlete UX change.
3. Still prefer **one** worker until Python output paths are per-job or concurrency stays 1 via locking.
4. Operator can `SELECT` failed jobs (`status = failed`) and inspect `internal_error_code`.

### Step C — Public launch

1. Durable worker loop: claim with `locked_at` / `locked_by`, increment `attempts`, backoff, mark failed after max attempts.
2. On startup, reclaim stale `running` locks (timeout policy).
3. Only then consider multiple replicas, and only with shared queue + safe engine concurrency.
4. Optional: move claim/dispatch to Redis/BullMQ or a managed queue while keeping Postgres (or equivalent) for status/result metadata.

---

## 7. Operational guidance

| Rule | Guidance |
|------|----------|
| **Private pilot replicas** | Run **exactly one** engine worker replica. |
| **Do not multi-replica yet** | Do not scale the engine horizontally until the durable queue is live and concurrency is safe. |
| **Monitor failed jobs** | Today: engine logs + app session `failed` state. After Postgres jobs: alert on `status = failed` and rising `attempts`. |
| **Work volume ≠ queue** | Mounting `RECRUITING_ENGINE_WORK_ROOT` persists scratch files only, not job state. |
| **Contact lake** | Never delete contact-lake data during queue upgrades or rollbacks. |
| **Secrets** | Job payloads must stay on the safe public contract; never store tokens or filesystem paths in `payload_safe_json` / public errors. |
| **No outreach** | Queue upgrades must not add email/SMS or contact automation. |

### Go / no-go reminders

- **Go for private pilot:** single replica, in-memory queue explicitly accepted, failed builds retried by the athlete as a new build.
- **No-go for public launch:** in-memory queue, multiple replicas without a shared durable queue, or no failed-job monitoring.

---

## Out of scope (this plan)

- Implementing the durable queue or changing `InMemoryJobQueue` behavior now
- Athlete UX changes
- New product features
- Outreach / send automation
- Changing the public recruiting-engine HTTP contract (except additive fields later if needed)

When implementation starts, update `services/recruiting-engine/README.md` and `docs/RECRUITING_BOARD_PRODUCTION_DEPLOYMENT.md` to retire the private-pilot-only in-memory language.
