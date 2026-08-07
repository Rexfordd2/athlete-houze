/**
 * Overwritten by `scripts/build-sites.ts` immediately before the OpenNext build.
 * Runtime health reads this constant from the compiled Worker artifact.
 * The checked-in default is null so missing Git metadata never fabricates a SHA.
 */
export const BAKED_RELEASE_SHA: string | null = null;
