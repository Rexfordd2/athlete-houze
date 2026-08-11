"use client";

import { useState, useTransition } from "react";
import {
  changeSupportMemberRoleAction,
  inviteSupportMemberAction,
  revokeSupportMemberAction,
  submitAthleteCheckInAction,
  submitCoachVerificationAction,
  submitParentPulseAction,
  submitTrainerCheckInAction,
} from "@/app/actions/support-team-actions";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import type { SupportTeamOverview } from "@/lib/support-team/types";

const INVITE_ROLES: { role: StakeholderRole; label: string }[] = [
  { role: "guardian", label: "Parent / guardian" },
  { role: "coach", label: "Coach" },
  { role: "trainer", label: "Trainer / specialist" },
  { role: "operator", label: "Athlete Houze operator" },
];

export function SupportTeamDashboard({
  overview,
}: {
  overview: SupportTeamOverview;
}) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [role, setRole] = useState<StakeholderRole>("guardian");

  function run(action: () => Promise<{ success: boolean; error?: string } & Record<string, unknown>>) {
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        setMessage(result.error ?? "Something went wrong");
        return;
      }
      if ("invitePath" in result && typeof result.invitePath === "string") {
        const absolute =
          typeof window !== "undefined"
            ? `${window.location.origin}${result.invitePath}`
            : String(result.invitePath);
        setInviteLink(absolute);
        setMessage(String(result.deliveryMessage ?? "Invite link ready."));
      } else {
        setMessage("Saved.");
        setInviteLink(null);
      }
    });
  }

  const athleteRequest = overview.openRequests.find((r) => r.kind === "athlete_checkin");
  const parentLink = overview.links.find(
    (l) => l.role === "guardian" && l.status === "active",
  );
  const coachLink = overview.links.find(
    (l) => l.role === "coach" && l.status === "active",
  );
  const trainerLink = overview.links.find(
    (l) => l.role === "trainer" && l.status === "active",
  );
  const parentRequest = overview.openRequests.find((r) => r.kind === "parent_pulse");
  const coachRequest = overview.openRequests.find(
    (r) => r.kind === "coach_verification",
  );
  const trainerRequest = overview.openRequests.find(
    (r) => r.kind === "trainer_checkin",
  );

  return (
    <div className="space-y-8">
      <div>
        <p className="font-hud text-xs uppercase tracking-[0.25em] text-gold">
          Support Team
        </p>
        <h2 className="mt-1 font-display text-3xl text-white">
          Collaborate without opening every private door
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-muted">
          Invite parents, coaches, trainers, and operators with least-privilege
          access. Check-ins fire only when relevant — not a weekly form for everyone.
        </p>
      </div>

      {message ? (
        <p
          className="rounded-sm border border-gold/30 bg-gold/10 px-3 py-2 text-sm text-gold"
          role="status"
        >
          {message}
        </p>
      ) : null}

      <GlassPanel accentColor="#c9a962">
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Invite someone
        </p>
        <p className="mt-2 text-sm text-muted">{overview.deliveryHonestyNote}</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1 text-sm text-muted">
            Role
            <select
              className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
              value={role}
              onChange={(e) => setRole(e.target.value as StakeholderRole)}
            >
              {INVITE_ROLES.map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            disabled={pending}
            className="min-h-11 rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
            onClick={() =>
              run(() =>
                inviteSupportMemberAction({ role, preferEmail: true }),
              )
            }
          >
            Create secure invite
          </button>
        </div>
        {inviteLink ? (
          <div className="mt-4 space-y-2">
            <p className="text-xs text-muted">
              Secure copyable link (share yourself — email was not sent):
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                readOnly
                className="min-h-11 flex-1 rounded-sm border border-white/15 bg-black/40 px-3 text-sm text-white"
                value={inviteLink}
                aria-label="Invite link"
              />
              <button
                type="button"
                className="min-h-11 rounded-sm border border-white/20 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                onClick={async () => {
                  await navigator.clipboard.writeText(inviteLink);
                  setMessage("Invite link copied.");
                }}
              >
                Copy link
              </button>
            </div>
          </div>
        ) : null}
      </GlassPanel>

      <div className="grid gap-4 lg:grid-cols-2">
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Team members
          </p>
          <ul className="mt-4 space-y-3">
            {overview.links.length === 0 ? (
              <li className="text-sm text-muted">No members yet.</li>
            ) : (
              overview.links.map((link) => (
                <li
                  key={link.id}
                  className="rounded-sm border border-white/10 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-white">
                        {link.displayLabel ?? link.roleLabel}
                      </p>
                      <p className="text-xs text-muted">
                        {link.roleLabel} · {link.status}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {link.status !== "revoked" ? (
                        <>
                          <button
                            type="button"
                            disabled={pending}
                            className="min-h-11 rounded-sm border border-white/20 px-3 font-hud text-[10px] uppercase tracking-wider text-white focus-visible:ring-2 focus-visible:ring-gold/60"
                            onClick={() =>
                              run(() =>
                                changeSupportMemberRoleAction({
                                  linkId: link.id,
                                  newRole:
                                    link.role === "coach" ? "trainer" : "coach",
                                }),
                              )
                            }
                          >
                            Role change
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            className="min-h-11 rounded-sm border border-red-400/40 px-3 font-hud text-[10px] uppercase tracking-wider text-red-200 focus-visible:ring-2 focus-visible:ring-gold/60"
                            onClick={() =>
                              run(() =>
                                revokeSupportMemberAction({ linkId: link.id }),
                              )
                            }
                          >
                            Revoke
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))
            )}
          </ul>
          {overview.pendingInvites.length > 0 ? (
            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
                Pending invites
              </p>
              <ul className="mt-2 space-y-2 text-xs text-muted">
                {overview.pendingInvites.map((inv) => (
                  <li key={inv.id}>
                    {inv.roleLabel} · expires {new Date(inv.expiresAt).toLocaleDateString()} ·{" "}
                    {inv.deliveryStatus} · token {inv.tokenPrefix}…
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </GlassPanel>

        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Open check-in requests
          </p>
          <p className="mt-2 text-sm text-muted">
            Triggered only when relevant (film gap, academic floor, coach verify,
            recovery floor) — not a weekly blast.
          </p>
          <ul className="mt-4 space-y-2 text-sm">
            {overview.openRequests.length === 0 ? (
              <li className="text-muted">No open requests right now.</li>
            ) : (
              overview.openRequests.map((r) => (
                <li key={r.id} className="text-white">
                  {r.kind.replaceAll("_", " ")} · {r.triggerKey}
                  {r.dueAt
                    ? ` · due ${new Date(r.dueAt).toLocaleDateString()}`
                    : ""}
                </li>
              ))
            )}
          </ul>
        </GlassPanel>
      </div>

      <GlassPanel accentColor="#3d8bfd">
        <p className="font-hud text-xs uppercase tracking-wider text-electric">
          Athlete check-in
        </p>
        <CheckInForm
          disabled={pending || !athleteRequest}
          hint={
            athleteRequest
              ? "Relevant request is open — share this week’s story."
              : "No athlete check-in request is open. Requests appear when film, barriers, or reviews need attention."
          }
          fields={[
            { name: "actionsCompleted", label: "Actions completed" },
            { name: "win", label: "Win" },
            { name: "challenge", label: "Challenge" },
            { name: "barrier", label: "Barrier" },
            { name: "lesson", label: "Lesson" },
            { name: "helpNeeded", label: "Help needed" },
            { name: "optionalEvidence", label: "Optional evidence", optional: true },
          ]}
          onSubmit={(payload) =>
            run(() =>
              submitAthleteCheckInAction({
                requestId: athleteRequest?.id,
                payload,
              }),
            )
          }
        />
      </GlassPanel>

      {parentLink ? (
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Parent pulse
          </p>
          <p className="mt-1 text-xs text-muted">
            Parents see progress and logistics — they cannot send athlete outreach.
          </p>
          <CheckInForm
            disabled={pending || !parentRequest}
            hint={
              parentRequest
                ? "Academic / share / logistics pulse is open."
                : "No parent pulse request — triggered when academic floor or share escalation is active."
            }
            fields={[
              { name: "observedChange", label: "Observed change" },
              { name: "logisticalBarrier", label: "Logistical barrier" },
              { name: "academicStability", label: "Academic stability" },
              { name: "supportNeeded", label: "Support needed" },
              { name: "progressNoticed", label: "Progress noticed" },
            ]}
            onSubmit={(payload) =>
              run(() =>
                submitParentPulseAction({
                  linkId: parentLink.id,
                  requestId: parentRequest?.id,
                  payload,
                }),
              )
            }
          />
        </GlassPanel>
      ) : null}

      {coachLink ? (
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Coach verification
          </p>
          <p className="mt-1 text-xs text-muted">
            Narrow athletic confirmation only — no family, financial, or private
            recovery fields.
          </p>
          <CheckInForm
            disabled={pending || !coachRequest}
            hint={
              coachRequest
                ? "Verification request is open."
                : "No coach verification request — triggered when claim verify or Lab confirm is needed."
            }
            fields={[
              { name: "attendanceOrIntent", label: "Attendance or intent" },
              { name: "currentStrength", label: "Current strength" },
              { name: "limitingFactor", label: "Limiting factor" },
              { name: "recommendation", label: "Recommendation" },
              { name: "optionalEvidence", label: "Optional evidence", optional: true },
            ]}
            onSubmit={(payload) =>
              run(() =>
                submitCoachVerificationAction({
                  linkId: coachLink.id,
                  requestId: coachRequest?.id,
                  payload,
                }),
              )
            }
          />
        </GlassPanel>
      ) : null}

      {trainerLink ? (
        <GlassPanel>
          <p className="font-hud text-xs uppercase tracking-wider text-gold">
            Trainer check-in
          </p>
          <CheckInForm
            disabled={pending || !trainerRequest}
            hint={
              trainerRequest
                ? "Recovery / readiness check-in is open."
                : "No trainer request — triggered when recovery floor is active."
            }
            fields={[
              { name: "domainFocus", label: "Domain focus" },
              { name: "readinessNote", label: "Readiness note (non-clinical)" },
              { name: "limitingFactor", label: "Limiting factor" },
              { name: "nextFocus", label: "Next focus" },
              { name: "optionalEvidence", label: "Optional evidence", optional: true },
            ]}
            onSubmit={(payload) =>
              run(() =>
                submitTrainerCheckInAction({
                  linkId: trainerLink.id,
                  requestId: trainerRequest?.id,
                  payload,
                }),
              )
            }
          />
        </GlassPanel>
      ) : null}

      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Recent check-ins
        </p>
        <ul className="mt-4 space-y-3 text-sm">
          {overview.checkIns.length === 0 ? (
            <li className="text-muted">None yet.</li>
          ) : (
            overview.checkIns.slice(0, 8).map((c) => (
              <li key={c.id} className="rounded-sm border border-white/10 p-3">
                <p className="text-white">
                  {c.kind.replaceAll("_", " ")} · {c.visibility}
                </p>
                <p className="mt-1 text-xs text-muted">
                  {new Date(c.submittedAt).toLocaleString()}
                </p>
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap text-xs text-muted">
                  {JSON.stringify(c.payload, null, 2)}
                </pre>
              </li>
            ))
          )}
        </ul>
      </GlassPanel>

      <GlassPanel>
        <p className="font-hud text-xs uppercase tracking-wider text-gold">
          Audit log
        </p>
        <ul className="mt-4 space-y-2 text-xs text-muted">
          {overview.recentAudit.length === 0 ? (
            <li>No audit events yet.</li>
          ) : (
            overview.recentAudit.map((a) => (
              <li key={a.id}>
                <span className="text-white">{a.action}</span> — {a.summary} ·{" "}
                {new Date(a.createdAt).toLocaleString()}
              </li>
            ))
          )}
        </ul>
      </GlassPanel>
    </div>
  );
}

function CheckInForm({
  fields,
  onSubmit,
  disabled,
  hint,
}: {
  fields: Array<{ name: string; label: string; optional?: boolean }>;
  onSubmit: (payload: Record<string, string>) => void;
  disabled?: boolean;
  hint: string;
}) {
  const [values, setValues] = useState<Record<string, string>>({});

  return (
    <form
      className="mt-4 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit(values);
        setValues({});
      }}
    >
      <p className="text-xs text-muted">{hint}</p>
      {fields.map((field) => (
        <label key={field.name} className="block text-sm text-muted">
          {field.label}
          <textarea
            className="mt-1 min-h-20 w-full rounded-sm border border-white/15 bg-black/40 px-3 py-2 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
            value={values[field.name] ?? ""}
            disabled={disabled}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, [field.name]: e.target.value }))
            }
            required={!field.optional}
          />
        </label>
      ))}
      <button
        type="submit"
        disabled={disabled}
        className="min-h-11 rounded-sm bg-white/10 px-4 font-hud text-xs uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
      >
        Submit
      </button>
    </form>
  );
}
