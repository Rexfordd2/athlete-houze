export function formatGoverningBodyLabel(body: string | null | undefined): string {
  const value = (body ?? "").trim().toLowerCase();
  if (value === "ncaa") return "NCAA";
  if (value === "naia") return "NAIA";
  if (value === "njcaa") return "NJCAA";
  if (value === "cccaa" || value === "3c2a") return "3C2A";
  return body?.trim() || "Unknown";
}

export function formatDivisionLabel(input: {
  governingBody?: string | null;
  division?: string | null;
  subdivision?: string | null;
}): string {
  const body = formatGoverningBodyLabel(input.governingBody);
  const subdivision = (input.subdivision ?? "").trim().toUpperCase();
  const division = (input.division ?? "").trim();
  if (body === "NCAA" && (subdivision === "FBS" || subdivision === "FCS")) {
    return `NCAA Division I ${subdivision}`;
  }
  if (body === "NCAA" && (division === "I" || division.toLowerCase() === "i")) {
    return "NCAA Division I";
  }
  if (body === "NCAA" && (division === "II" || division.toLowerCase() === "ii")) {
    return "NCAA Division II";
  }
  if (body === "NCAA" && (division === "III" || division.toLowerCase() === "iii")) {
    return "NCAA Division III";
  }
  if (body === "NAIA") return "NAIA";
  if (body === "NJCAA") return "NJCAA";
  if (body === "3C2A") return "3C2A";
  return [body, division].filter(Boolean).join(" ").trim() || "Unknown";
}

export function formatProgramLabel(program: {
  governingBody?: string | null;
  division?: string | null;
  subdivision?: string | null;
  conference?: string | null;
}): string {
  const division = formatDivisionLabel(program);
  return program.conference ? `${division} · ${program.conference}` : division;
}
