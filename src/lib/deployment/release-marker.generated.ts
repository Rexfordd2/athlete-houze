/**
 * Overwritten by the OpenNext site-build scripts immediately before packaging.
 * Runtime health reads this constant from the compiled Worker artifact.
 * The checked-in default is null so missing Git metadata never fabricates a SHA.
 */
export const BAKED_RELEASE_SHA: string | null = null;
