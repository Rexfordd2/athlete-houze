export function normalizeWhitespace(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

export function normalizePhoneDigits(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function normalizeOrganizationName(org?: string | null): string {
  if (!org?.trim()) return "";
  return normalizeWhitespace(org);
}

export interface BuildContactKeyInput {
  email?: string | null;
  phone?: string | null;
  displayName?: string | null;
  organizationName?: string | null;
}

export function buildContactKey(input: BuildContactKeyInput): string {
  const email = input.email?.trim();
  if (email) {
    return `email:${email.toLowerCase()}`;
  }

  const phone = input.phone?.trim();
  if (phone) {
    const digits = normalizePhoneDigits(phone);
    if (digits) {
      return `phone:${digits}`;
    }
  }

  const name = input.displayName?.trim();
  if (!name) {
    throw new Error("Cannot build contact key without email, phone, or displayName");
  }

  const org = normalizeOrganizationName(input.organizationName);
  return `nameorg:${normalizeWhitespace(name)}:${org || "none"}`;
}

export function buildPartnerKey(partnerType: string, name: string): string {
  return `${partnerType}:${normalizeWhitespace(name)}`;
}

export function buildInterviewKey(input: {
  contactId?: string | null;
  segment: string;
  interviewDate?: string | null;
  manualKey?: string;
}): string {
  if (input.manualKey) {
    return input.manualKey;
  }
  const contactPart = input.contactId ?? "no-contact";
  const datePart = input.interviewDate ?? "no-date";
  return `contact:${contactPart}:${input.segment}:${datePart}`;
}

export function buildCommitmentKey(input: {
  commitmentType: string;
  athleteId?: string | null;
  packageId?: string | null;
  partnerId?: string | null;
  evidenceSummary?: string | null;
  startDate?: string | null;
}): string {
  if (
    input.commitmentType === "founding_athlete_reservation" &&
    input.athleteId &&
    input.packageId
  ) {
    return `founding:${input.athleteId}:${input.packageId}`;
  }

  if (
    input.partnerId &&
    (input.commitmentType === "sponsor_loi" ||
      input.commitmentType === "sponsor_interest" ||
      input.commitmentType.startsWith("school_") ||
      input.commitmentType.startsWith("club_") ||
      input.commitmentType.startsWith("facility_"))
  ) {
    if (input.commitmentType === "sponsor_loi") {
      return `sponsor:${input.partnerId}:${input.commitmentType}`;
    }
    return `partner:${input.partnerId}:${input.commitmentType}`;
  }

  const summary = input.evidenceSummary
    ? normalizeWhitespace(input.evidenceSummary).slice(0, 40)
    : "none";
  const date = input.startDate ?? "no-date";
  return `${input.commitmentType}:${summary}:${date}`;
}

export function buildMetricKey(cohortId: string | null | undefined, metricDate: string): string {
  if (cohortId) {
    return `cohort:${cohortId}:${metricDate}`;
  }
  return `global:${metricDate}`;
}

export function buildOutreachDraftKey(input: {
  audience: string;
  draftType: string;
  contactId?: string | null;
  partnerId?: string | null;
}): string {
  const target = input.contactId
    ? `contact:${input.contactId}`
    : input.partnerId
      ? `partner:${input.partnerId}`
      : "general";
  return `draft:${target}:${input.audience}:${input.draftType}`;
}
