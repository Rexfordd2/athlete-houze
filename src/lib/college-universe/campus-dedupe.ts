export type CampusLike = {
  campusName: string;
  campusKind: string;
  city: string | null;
  state: string | null;
};

export function dedupeCampuses<T extends CampusLike>(
  campuses: T[],
  institutionName?: string | null,
): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const campus of campuses) {
    const name = campus.campusName.trim().toLowerCase();
    const kind = campus.campusKind.trim().toLowerCase();
    const city = (campus.city ?? "").trim().toLowerCase();
    const key = `${name}|${kind}|${city}|${(campus.state ?? "").toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(campus);
  }
  if (out.length <= 1) return out;
  const institution = (institutionName ?? "").trim().toLowerCase();
  if (!institution) return out;
  const mains = out.filter((row) => row.campusKind === "main");
  if (mains.length <= 1) return out;
  const uniqueMains = new Map<string, T>();
  for (const campus of out) {
    if (campus.campusKind !== "main") {
      uniqueMains.set(`other:${campus.campusName}:${campus.city}`, campus);
      continue;
    }
    const key = `${(campus.city ?? "").toLowerCase()}|${(campus.state ?? "").toLowerCase()}`;
    if (!uniqueMains.has(key)) uniqueMains.set(key, campus);
  }
  return [...uniqueMains.values()];
}
