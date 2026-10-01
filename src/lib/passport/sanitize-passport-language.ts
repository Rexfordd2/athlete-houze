const UNSAFE_PHRASES: Array<{ pattern: RegExp; replacement: string }> = [
  {
    pattern: /guaranteed\s+scholarship/gi,
    replacement: "scholarship readiness to be evaluated",
  },
  {
    pattern: /guaranteed\s+NIL\s+deal/gi,
    replacement: "NIL opportunity readiness to be evaluated",
  },
  {
    pattern: /guaranteed\s+offer/gi,
    replacement: "offer readiness to be evaluated",
  },
  {
    pattern: /guaranteed\s+followers/gi,
    replacement: "audience growth to be tracked",
  },
  {
    pattern: /guaranteed\s+money/gi,
    replacement: "earnings potential to be evaluated",
  },
  {
    pattern: /NCAA\s+approved/gi,
    replacement: "compliance review recommended",
  },
  {
    pattern: /compliance\s+guaranteed/gi,
    replacement: "compliance review recommended",
  },
  {
    pattern: /injury\s+proof/gi,
    replacement: "injury risk management focus",
  },
  {
    pattern: /prevents\s+injury/gi,
    replacement: "supports recovery and load management",
  },
  {
    pattern: /official\s+school\s+endorsement/gi,
    replacement: "school fit summary based on available data",
  },
];

export interface SanitizeResult {
  text: string;
  warnings: string[];
  hadUnsafeLanguage: boolean;
}

export function sanitizePassportLanguage(text: string): SanitizeResult {
  const warnings: string[] = [];
  let sanitized = text;

  for (const { pattern, replacement } of UNSAFE_PHRASES) {
    if (pattern.test(sanitized)) {
      warnings.push(`Removed unsafe phrase matching: ${pattern.source}`);
      sanitized = sanitized.replace(pattern, replacement);
    }
    pattern.lastIndex = 0;
  }

  return {
    text: sanitized,
    warnings,
    hadUnsafeLanguage: warnings.length > 0,
  };
}

export function sanitizePassportFields<T extends Record<string, unknown>>(
  fields: T,
): { fields: T; warnings: string[]; hadUnsafeLanguage: boolean } {
  const allWarnings: string[] = [];
  let hadUnsafe = false;
  const result = { ...fields };

  for (const [key, value] of Object.entries(result)) {
    if (typeof value === "string") {
      const { text, warnings, hadUnsafeLanguage } = sanitizePassportLanguage(value);
      (result as Record<string, unknown>)[key] = text;
      allWarnings.push(...warnings);
      hadUnsafe = hadUnsafe || hadUnsafeLanguage;
    } else if (Array.isArray(value) && value.every((v) => typeof v === "string")) {
      const sanitizedItems = value.map((item) => {
        const { text, warnings, hadUnsafeLanguage } = sanitizePassportLanguage(item);
        allWarnings.push(...warnings);
        hadUnsafe = hadUnsafe || hadUnsafeLanguage;
        return text;
      });
      (result as Record<string, unknown>)[key] = sanitizedItems;
    }
  }

  return { fields: result, warnings: allWarnings, hadUnsafeLanguage: hadUnsafe };
}
