const PASSPORT_SHARE_PATH_RE = /\/passport\/share\/[A-Za-z0-9_-]+/gi;

export function appendPassportShareToDraftBody(
  body: string,
  shareUrl: string,
): string {
  const url = shareUrl.trim();
  if (!url) return body;
  if (body.includes(url)) return body;
  const trimmed = body.trim();
  return trimmed ? `${trimmed}\n\nPassport: ${url}` : `Passport: ${url}`;
}

export function retainedPassportSharePaths(
  body: string,
  activeUrl: string | null | undefined,
): string[] {
  const found = body.match(PASSPORT_SHARE_PATH_RE) ?? [];
  const activePath =
    activeUrl?.split("?")[0]?.replace(/^https?:\/\/[^/]+/i, "") ?? null;
  return [
    ...new Set(
      found.filter((path) => !activePath || path.split("?")[0] !== activePath),
    ),
  ];
}
