/**
 * Assertions that fail release / external QA when public live-beta surfaces expose
 * legacy Recruiter Map fiction, operator repo paths, or unlabeled demo athlete copy.
 *
 * Explicitly labeled Demo routes (`/demo`…) may show fictional fixtures.
 */

/** Routes that intentionally host labeled demo / mock recruiting fiction. */
export function isExplicitDemoSurface(path: string): boolean {
  const normalized = path.split("?")[0] ?? path;
  return (
    normalized === "/demo" ||
    normalized.startsWith("/demo/") ||
    normalized === "/ecosystem-demo"
  );
}

export type PublicSurfaceLeak = {
  id: string;
  pattern: RegExp;
  /** When true, leak is allowed only on explicitly labeled demo surfaces. */
  demoOnly: boolean;
};

export const PUBLIC_SURFACE_LEAK_RULES: readonly PublicSurfaceLeak[] = [
  {
    id: "fictional_sample_schools",
    pattern: /Fictional sample schools/i,
    demoOnly: true,
  },
  {
    id: "football_contact_engine_path",
    pattern: /tools\/football-contact-engine/i,
    demoOnly: false,
  },
  {
    id: "windows_user_path",
    pattern: /[A-Za-z]:\\Users\\/i,
    demoOnly: false,
  },
  {
    id: "unix_user_path",
    pattern: /\/Users\/[^/\s"'<>]+/i,
    demoOnly: false,
  },
  {
    id: "contact_lake_csv",
    pattern: /contact_lake[^"'<\s]*\.csv/i,
    demoOnly: false,
  },
  {
    id: "generic_operator_csv_path",
    pattern: /(?:outputs|data)\/[^"'<\s]+\.csv/i,
    demoOnly: false,
  },
  {
    id: "internal_repo_instruction",
    pattern: /cd\s+tools\/football-contact-engine/i,
    demoOnly: false,
  },
  {
    id: "unlabeled_demo_athlete_copy",
    pattern: /\bDemo athlete\b|\bDEMO_ATHLETE_ID\b/i,
    demoOnly: true,
  },
] as const;

export function findPublicSurfaceLeaks(
  path: string,
  body: string,
): string[] {
  const blockers: string[] = [];
  const demoSurface = isExplicitDemoSurface(path);

  for (const rule of PUBLIC_SURFACE_LEAK_RULES) {
    if (!rule.pattern.test(body)) continue;

    if (rule.demoOnly) {
      if (!demoSurface) {
        blockers.push(
          `${path}: exposes "${rule.id}" outside an explicit Demo surface`,
        );
      } else if (
        rule.id === "fictional_sample_schools" ||
        rule.id === "unlabeled_demo_athlete_copy"
      ) {
        // Demo surface must still be labeled "Demo" in the HTML.
        if (!/\bDemo\b/i.test(body)) {
          blockers.push(
            `${path}: exposes "${rule.id}" without an explicit Demo label in the page`,
          );
        }
      }
      continue;
    }

    blockers.push(`${path}: exposes forbidden public leak "${rule.id}"`);
  }

  return blockers;
}

/**
 * Legacy Recruiter Map must not render on public hosts — RC redirects to Recruiting Board.
 */
export function checkLegacyRecruiterMapSurface(
  path: string,
  status: number,
  body: string,
): string[] {
  if (path !== "/dashboard/recruiter-map" && path !== "/recruiting-board") {
    return [];
  }

  const blockers: string[] = [];
  if (status === 200 && path === "/dashboard/recruiter-map") {
    blockers.push(
      `${path}: expected redirect to Recruiting Board; got HTTP 200 (stale Recruiter Map risk)`,
    );
    if (/Fictional sample schools/i.test(body)) {
      blockers.push(
        `${path}: HTTP 200 body contains fictional sample schools on a live-beta bookmark`,
      );
    }
    if (/tools\/football-contact-engine/i.test(body)) {
      blockers.push(
        `${path}: HTTP 200 body contains football-contact-engine path`,
      );
    }
    if (/Football Opportunity Graph/i.test(body) && /Recruiter Map/i.test(body)) {
      blockers.push(
        `${path}: HTTP 200 body still renders obsolete Recruiter Map / Opportunity Graph UI`,
      );
    }
  }
  if (status === 200 && path === "/recruiting-board") {
    // Public board is a real 200 surface. Fail closed on obsolete Recruiter Map fiction.
    if (/Fictional sample schools/i.test(body)) {
      blockers.push(
        `${path}: public Recruiting Board must not show fictional sample schools`,
      );
    }
    if (/tools\/football-contact-engine/i.test(body)) {
      blockers.push(
        `${path}: public Recruiting Board must not expose football-contact-engine paths`,
      );
    }
    if (/Intelligence Layer/i.test(body) && !/Recruiting Board/i.test(body)) {
      blockers.push(
        `${path}: HTTP 200 body looks like an alternate Sites shell, not the Athlete Houze Recruiting Board`,
      );
    }
  }
  return blockers;
}
