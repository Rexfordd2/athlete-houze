"use client";

import { useState, useTransition } from "react";
import {
  changeSupportMemberRoleAction,
  inviteSupportMemberAction,
  revokeSupportMemberAction,
} from "@/app/actions/support-team-actions";
import { GlassPanel } from "@/components/ui/GlassPanel";
import type { StakeholderRole } from "@/db/schema/athlete-graph";
import type {
  BoardMemberView,
  BoardPendingInviteView,
} from "@/lib/support-team/load-board";

const DELIVERY_STATUS_COPY: Record<string, string> = {
  link_ready: "invite link ready to share",
  email_sent: "invite emailed",
};

const INVITE_ROLES: { role: StakeholderRole; label: string }[] = [
  { role: "guardian", label: "Parent / guardian" },
  { role: "coach", label: "Coach" },
  { role: "trainer", label: "Trainer / specialist" },
  { role: "operator", label: "Athlete Houze operator" },
];

export function SupportMembersPanel({
  members,
  pendingInvites,
  canManageMembers,
  deliveryHonestyNote,
  athleteId,
}: {
  members: BoardMemberView[];
  pendingInvites: BoardPendingInviteView[];
  canManageMembers: boolean;
  deliveryHonestyNote: string;
  athleteId: string;
}) {
  const [pending, startTransition] = useTransition();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [role, setRole] = useState<StakeholderRole>("guardian");
  const [nextRole, setNextRole] = useState<Record<string, StakeholderRole>>({});

  function run(
    action: () => Promise<
      { success: boolean; error?: string } & Record<string, unknown>
    >,
  ) {
    setNotice(null);
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (!result.success) {
        setError(result.error ?? "Something went wrong. Nothing was saved.");
        return;
      }
      if (typeof result.invitePath === "string") {
        setInviteLink(
          typeof window !== "undefined"
            ? `${window.location.origin}${result.invitePath}`
            : result.invitePath,
        );
        setNotice(String(result.deliveryMessage ?? "Invite link ready."));
        return;
      }
      setInviteLink(null);
      setNotice("Saved.");
    });
  }

  return (
    <div className="space-y-6">
      {notice ? (
        <p
          className="rounded-sm border border-gold/30 bg-gold/10 px-3 py-2 text-sm text-gold"
          role="status"
        >
          {notice}
        </p>
      ) : null}
      {error ? (
        <p
          className="rounded-sm border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-100"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {canManageMembers ? (
        <GlassPanel accentColor="#c9a962">
          <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold">
            Invite someone
          </h2>
          <p className="mt-2 text-sm text-muted">{deliveryHonestyNote}</p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            {/*
              Keep the label text outside the select. Nesting options inside a
              wrapping <label> makes Playwright's exact getByLabel("Role") miss
              because the label's textContent includes every option name.
            */}
            <div className="flex flex-1 flex-col gap-1 text-sm text-muted">
              <label htmlFor="support-invite-role">Role</label>
              <select
                id="support-invite-role"
                aria-label="Role"
                className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as StakeholderRole)
                }
              >
                {INVITE_ROLES.map((option) => (
                  <option key={option.role} value={option.role}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={pending}
              className="min-h-11 rounded-sm bg-gold/20 px-4 font-hud text-xs uppercase tracking-wider text-gold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
              onClick={() =>
                run(() =>
                  inviteSupportMemberAction({
                    role,
                    preferEmail: true,
                    expectedAthleteId: athleteId,
                  }),
                )
              }
            >
              Create secure invite
            </button>
          </div>

          {inviteLink ? (
            <div className="mt-4 space-y-2">
              <p className="text-xs text-muted">
                Secure copyable link — share it yourself, no email was sent:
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
                    setNotice("Invite link copied.");
                  }}
                >
                  Copy link
                </button>
              </div>
            </div>
          ) : null}
        </GlassPanel>
      ) : null}

      <GlassPanel>
        <h2 className="font-hud text-xs uppercase tracking-[0.18em] text-gold">
          Team members
        </h2>
        <ul className="mt-4 space-y-3">
          {members.length === 0 ? (
            <li className="text-sm text-muted">
              No parents, coaches, or trainers are linked yet.
            </li>
          ) : (
            members.map((member) => (
              <li
                key={member.id}
                className="rounded-sm border border-white/10 p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-white">
                      {member.displayLabel ?? member.roleLabel}
                      {member.isSelf ? " (you)" : ""}
                    </p>
                    <p className="text-xs text-muted">
                      {member.roleLabel} · {member.status}
                    </p>
                  </div>
                  {canManageMembers && member.status !== "revoked" ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="sr-only" htmlFor={`role-${member.id}`}>
                        New role for {member.displayLabel ?? member.roleLabel}
                      </label>
                      <select
                        id={`role-${member.id}`}
                        className="min-h-11 rounded-sm border border-white/15 bg-black/40 px-3 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60"
                        value={nextRole[member.id] ?? member.role}
                        onChange={(event) =>
                          setNextRole((prev) => ({
                            ...prev,
                            [member.id]: event.target.value as StakeholderRole,
                          }))
                        }
                      >
                        {INVITE_ROLES.map((option) => (
                          <option key={option.role} value={option.role}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={
                          pending ||
                          (nextRole[member.id] ?? member.role) === member.role
                        }
                        className="min-h-11 rounded-sm border border-white/20 px-3 font-hud text-[10px] uppercase tracking-wider text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
                        onClick={() =>
                          run(() =>
                            changeSupportMemberRoleAction({
                              linkId: member.id,
                              newRole:
                                nextRole[member.id] ??
                                (member.role as StakeholderRole),
                              expectedAthleteId: athleteId,
                            }),
                          )
                        }
                      >
                        Apply role
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        className="min-h-11 rounded-sm border border-rose-400/40 px-3 font-hud text-[10px] uppercase tracking-wider text-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold/60 disabled:opacity-50"
                        onClick={() =>
                          run(() =>
                            revokeSupportMemberAction({
                              linkId: member.id,
                              expectedAthleteId: athleteId,
                            }),
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))
          )}
        </ul>

        {pendingInvites.length > 0 ? (
          <div className="mt-4 border-t border-white/10 pt-4">
            <p className="font-hud text-[10px] uppercase tracking-wider text-muted">
              Pending invites
            </p>
            {/*
              The token prefix used to be printed here. It told the person
              managing the roster nothing they could act on and put part of an
              invitation secret on screen, so only the role, the delivery
              state, and the expiry are shown.
            */}
            <ul className="mt-2 space-y-2 text-xs text-muted">
              {pendingInvites.map((invite) => (
                <li key={invite.id}>
                  {invite.roleLabel} · {DELIVERY_STATUS_COPY[invite.deliveryStatus] ??
                    invite.deliveryStatus.replaceAll("_", " ")}{" "}
                  · expires {new Date(invite.expiresAt).toLocaleDateString()}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </GlassPanel>
    </div>
  );
}
