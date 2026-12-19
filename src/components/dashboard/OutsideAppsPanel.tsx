"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HydratedTimestamp } from "@/components/ui/HydratedTimestamp";
import type { ExternalAppCard, ExternalAppsView } from "@/lib/integrations/external/view";

const CATEGORY_LABEL: Record<string, string> = {
  film_recruiting: "Film and recruiting",
  stats: "Stats",
  nil: "NIL",
  eligibility: "Eligibility",
  training_vbt: "Velocity training",
  wearable: "Wearable",
  force_testing: "Force testing",
};

const KIND_LABEL: Record<string, string> = {
  vbt_sets: "Velocity sets",
  season_stats: "Season stats",
  nil_deals: "Deal list",
  metric_rows: "Other measurements (date, metric, value)",
};

type ImportSummary = {
  ok: boolean;
  rowsRead: number;
  rowsUsed: number;
  skipped: Array<{ row: number; reason: string }>;
  unmappedColumns: string[];
  warnings: string[];
  error?: string;
};

function statusLabel(card: ExternalAppCard): string {
  const status = card.connection?.status;
  if (status === "connected") return "Connected";
  if (status === "self_reported") return "Linked";
  if (status === "authorization_expired") return "Sign in again";
  if (status === "error") return "Needs attention";
  return card.paths.includes("file_import") && card.paths.length === 1 ? "File upload" : "Not linked";
}

const buttonClass =
  "inline-flex min-h-11 items-center rounded-sm border border-gold/40 bg-gold/10 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50";
const quietButtonClass =
  "inline-flex min-h-11 items-center rounded-sm border border-white/20 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50";
const inputClass =
  "min-h-11 w-full rounded-sm border border-white/20 bg-black/30 px-3 text-sm text-white placeholder:text-white/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60";

async function readError(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return typeof body.error === "string" && body.error.length < 200 ? body.error : fallback;
  } catch {
    return fallback;
  }
}

function AppCard({
  athleteId,
  canManage,
  card,
}: {
  athleteId: string;
  canManage: boolean;
  card: ExternalAppCard;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [reference, setReference] = useState("");
  const [kind, setKind] = useState<string>(card.importKinds[0] ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);

  const linkPath = card.paths.includes("self_reported_id")
    ? "self_reported_id"
    : card.paths.includes("profile_link")
      ? "profile_link"
      : null;
  const connection = card.connection;
  const linked = connection?.status === "self_reported";
  const oauthConnected =
    connection?.status === "connected" ||
    connection?.status === "authorization_expired" ||
    connection?.status === "error";

  function run(failure: string, work: () => Promise<void>) {
    setMessage(null);
    startTransition(async () => {
      try {
        await work();
      } catch {
        setMessage(failure);
      }
    });
  }

  function saveReference() {
    run("Could not save it.", async () => {
      const res = await fetch("/api/integrations/external/profile-link", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId, provider: card.id, value: reference }),
      });
      if (!res.ok) {
        setMessage(await readError(res, "Could not save it."));
        return;
      }
      setReference("");
      router.refresh();
    });
  }

  function remove() {
    run("Could not remove it.", async () => {
      const res = await fetch(`/api/integrations/external/${card.id}/disconnect`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId }),
      });
      if (!res.ok) {
        setMessage(await readError(res, "Could not remove it."));
        return;
      }
      router.refresh();
    });
  }

  function sync() {
    run("Could not sync.", async () => {
      const res = await fetch(`/api/integrations/external/${card.id}/sync`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ athleteId }),
      });
      const body = (await res.json().catch(() => null)) as
        | { ok?: boolean; signalsWritten?: number; errorCode?: string; error?: string }
        | null;
      if (body?.ok) {
        setMessage(
          body.signalsWritten
            ? `Added ${body.signalsWritten} new reading${body.signalsWritten === 1 ? "" : "s"}.`
            : "Up to date. Nothing new since the last sync.",
        );
      } else if (body?.errorCode === "AUTH_EXPIRED") {
        setMessage(`${card.name} needs you to sign in again.`);
      } else {
        setMessage(body?.error ?? `${card.name} didn't answer. Try again later.`);
      }
      router.refresh();
    });
  }

  function upload() {
    if (!file) return;
    run("Could not upload the file.", async () => {
      const form = new FormData();
      form.set("athleteId", athleteId);
      form.set("provider", card.id);
      form.set("kind", kind);
      form.set("file", file);
      const res = await fetch("/api/integrations/external/import", { method: "POST", body: form });
      const body = (await res.json().catch(() => null)) as
        | { result?: ImportSummary; signalsWritten?: number; error?: string }
        | null;
      if (body?.result) {
        setSummary(body.result);
        if (body.result.ok) {
          setMessage(
            `Added ${body.signalsWritten ?? 0} new reading${body.signalsWritten === 1 ? "" : "s"} from ${body.result.rowsUsed} row${body.result.rowsUsed === 1 ? "" : "s"}.`,
          );
        }
      } else {
        setSummary(null);
        setMessage(body?.error ?? "Could not upload the file.");
      }
    });
  }

  return (
    <li
      data-outside-app={card.id}
      data-outside-app-status={connection?.status ?? "none"}
      className="space-y-3 rounded-sm border border-white/15 bg-black/20 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{card.name}</h3>
          <p className="font-hud text-[10px] uppercase tracking-wide text-muted">
            {CATEGORY_LABEL[card.category] ?? card.category}
          </p>
        </div>
        <span className="rounded-sm border border-white/20 px-2 py-1 font-hud text-[10px] uppercase tracking-wide text-gold">
          {statusLabel(card)}
        </span>
      </div>
      <p className="text-xs text-white/75">Brings in: {card.data.join(", ")}</p>

      {linked && connection?.reference ? (
        <p className="break-all text-xs text-white">
          {linkPath === "self_reported_id" ? "ID" : "Link"}: {connection.reference}{" "}
          <span className="text-muted">(self-reported, not checked by Athlete Houze)</span>
        </p>
      ) : null}

      {oauthConnected && connection ? (
        <p className="text-xs text-muted">
          {connection.lastSyncAt ? (
            <>
              Last sync <HydratedTimestamp instant={connection.lastSyncAt} style="dateTime" />
            </>
          ) : (
            "No sync yet."
          )}
        </p>
      ) : null}

      {canManage && linkPath ? (
        card.blocked[linkPath] ? (
          <p className="text-xs text-muted">{card.blocked[linkPath]}</p>
        ) : (
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="sr-only" htmlFor={`ref-${card.id}`}>
              {linkPath === "self_reported_id" ? `${card.name} number` : `${card.name} profile link`}
            </label>
            <input
              id={`ref-${card.id}`}
              className={inputClass}
              value={reference}
              maxLength={300}
              inputMode={linkPath === "self_reported_id" ? "numeric" : "url"}
              placeholder={linkPath === "self_reported_id" ? "Your NCAA ID" : "Paste your profile link"}
              onChange={(event) => setReference(event.target.value)}
            />
            <button
              type="button"
              className={buttonClass}
              disabled={pending || reference.trim().length === 0}
              onClick={saveReference}
            >
              {linked ? "Replace" : "Save"}
            </button>
          </div>
        )
      ) : null}

      {canManage && card.paths.includes("file_import") ? (
        card.blocked.file_import ? (
          <p className="text-xs text-muted">{card.blocked.file_import}</p>
        ) : (
          <div className="space-y-2">
            {card.importKinds.length > 1 ? (
              <label className="block text-xs text-muted">
                File type
                <select
                  className={`${inputClass} mt-1`}
                  value={kind}
                  onChange={(event) => setKind(event.target.value)}
                >
                  {card.importKinds.map((value) => (
                    <option key={value} value={value}>
                      {KIND_LABEL[value] ?? value}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <label className="sr-only" htmlFor={`file-${card.id}`}>
                {card.name} CSV export
              </label>
              <input
                id={`file-${card.id}`}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="min-h-11 text-xs text-white file:mr-3 file:min-h-11 file:rounded-sm file:border file:border-white/20 file:bg-transparent file:px-3 file:text-white"
                onChange={(event) => {
                  setFile(event.target.files?.[0] ?? null);
                  setSummary(null);
                }}
              />
              <button type="button" className={buttonClass} disabled={pending || !file} onClick={upload}>
                {pending ? "Working…" : "Upload CSV"}
              </button>
            </div>
            <p className="text-xs text-muted">CSV up to 2 MB. The file itself is not kept.</p>
          </div>
        )
      ) : null}

      {summary ? (
        <div className="space-y-1 text-xs text-muted" aria-live="polite">
          {summary.ok ? (
            <p>
              Read {summary.rowsRead} row{summary.rowsRead === 1 ? "" : "s"}, used {summary.rowsUsed}
              {summary.skipped.length ? `, skipped ${summary.skipped.length}` : ""}.
            </p>
          ) : (
            <p className="text-amber-200">{summary.error ?? "The file couldn't be read."}</p>
          )}
          {summary.unmappedColumns.length ? (
            <p>Columns not used: {summary.unmappedColumns.slice(0, 12).join(", ")}</p>
          ) : null}
          {summary.warnings.slice(0, 3).map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          {summary.skipped.slice(0, 3).map((item) => (
            <p key={item.row}>
              Row {item.row}: {item.reason}
            </p>
          ))}
        </div>
      ) : null}

      {canManage && card.paths.includes("oauth_connect") ? (
        card.blocked.oauth_connect ? (
          <p className="text-xs text-muted">{card.blocked.oauth_connect}</p>
        ) : !card.oauthReady ? (
          <p className="text-xs text-muted">Connecting {card.name} isn&apos;t switched on yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {connection?.status === "connected" ? (
              <button type="button" className={buttonClass} disabled={pending} onClick={sync}>
                {pending ? "Working…" : "Sync now"}
              </button>
            ) : (
              <a
                className={buttonClass}
                href={`/api/integrations/external/${card.id}/authorize?athleteId=${encodeURIComponent(athleteId)}`}
              >
                {oauthConnected ? `Sign in to ${card.name} again` : `Connect ${card.name}`}
              </a>
            )}
          </div>
        )
      ) : null}

      {canManage && (linked || oauthConnected) ? (
        <button type="button" className={quietButtonClass} disabled={pending} onClick={remove}>
          {oauthConnected ? "Disconnect" : "Remove"}
        </button>
      ) : null}

      {message ? (
        <p className="text-xs text-amber-200" aria-live="polite">
          {message}
        </p>
      ) : null}
    </li>
  );
}

export function OutsideAppsPanel({
  athleteId,
  canManage,
  view,
  notice,
}: {
  athleteId: string;
  canManage: boolean;
  view: ExternalAppsView;
  notice: string | null;
}) {
  return (
    <section aria-labelledby="outside-apps-heading" className="space-y-4">
      <h2 id="outside-apps-heading" className="font-display text-xl text-white">
        Your other sports apps
      </h2>
      <p className="text-sm text-muted">
        Bring in data from apps you already use. Everything you add stays private to you,
        is marked as coming from that app, and is never checked or shared by Athlete Houze.
        {canManage ? null : " Only the athlete or a parent with consent rights can add or remove apps."}
      </p>
      {notice ? (
        <p role="status" className="rounded-sm border border-gold/30 bg-gold/5 p-3 text-sm text-white">
          {notice}
        </p>
      ) : null}
      <ul className="grid gap-3 md:grid-cols-2">
        {view.cards.map((card) => (
          <AppCard key={card.id} athleteId={athleteId} canManage={canManage} card={card} />
        ))}
      </ul>
      {view.planned.length ? (
        <p className="text-xs text-muted">
          Coming later: {view.planned.map((item) => item.name).join(", ")}.
        </p>
      ) : null}
    </section>
  );
}
