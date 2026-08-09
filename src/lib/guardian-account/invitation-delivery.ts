/**
 * Invitation delivery port. Resend may be wired behind this interface, but
 * production email remains disabled while GUARDIAN_INVITES_ENABLED is false.
 *
 * Never log invitation tokens or email bodies.
 */

import { isGuardianInvitesEnabled, type GuardianAccountFlagEnv } from "./feature-flags";
import { buildInvitationEmailSubject } from "./invitation";

export type InvitationDeliveryRequest = {
  /** Opaque delivery target id — not logged as raw email in this phase. */
  recipientHandle: string;
  idempotencyKey: string;
  /** Raw token is accepted by the port but must never be logged. */
  rawToken: string;
};

export type InvitationDeliveryResult =
  | {
      ok: true;
      status: "queued_preview" | "suppressed_flag_disabled" | "idempotent_replay";
      subject: string;
    }
  | {
      ok: false;
      reason: "flag_disabled" | "missing_provider" | "rate_limited";
      explanation: string;
    };

export interface InvitationDeliveryPort {
  send(request: InvitationDeliveryRequest): Promise<InvitationDeliveryResult>;
}

/**
 * Fail-closed delivery adapter. Does not call Resend. Records idempotency only.
 */
export function createDisabledInvitationDelivery(input?: {
  env?: GuardianAccountFlagEnv & { RESEND_API_KEY?: string };
  sentKeys?: Set<string>;
}): InvitationDeliveryPort {
  const sentKeys = input?.sentKeys ?? new Set<string>();
  const env = input?.env ?? process.env;

  return {
    async send(request) {
      const subject = buildInvitationEmailSubject();
      if (!isGuardianInvitesEnabled(env)) {
        return {
          ok: false,
          reason: "flag_disabled",
          explanation:
            "Guardian invitation email is disabled. GUARDIAN_INVITES_ENABLED is false and production email stays off.",
        };
      }
      // Even if the invite flag were true, no Resend provider is configured in
      // this foundation — fail closed rather than silently mocking delivery.
      const resendKey =
        ("RESEND_API_KEY" in env ? env.RESEND_API_KEY : process.env.RESEND_API_KEY)?.trim() ??
        "";
      if (!resendKey) {
        return {
          ok: false,
          reason: "missing_provider",
          explanation:
            "Invitation email provider is not configured. No message was sent.",
        };
      }
      if (sentKeys.has(request.idempotencyKey)) {
        return {
          ok: true,
          status: "idempotent_replay",
          subject,
        };
      }
      sentKeys.add(request.idempotencyKey);
      return {
        ok: true,
        status: "queued_preview",
        subject,
      };
    },
  };
}

/** Redact delivery diagnostics — never include token or body. */
export function toSafeDeliveryLog(result: InvitationDeliveryResult): Record<string, string> {
  if (result.ok) {
    return { status: result.status, subject: result.subject };
  }
  return { status: "failed", reason: result.reason };
}
