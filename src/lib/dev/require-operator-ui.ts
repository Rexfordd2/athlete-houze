import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { assertOperatorUiEnabled } from "@/lib/dev/mvp-guards";

/**
 * Soft operator UI gate (env / optional token). Not a full auth replacement.
 */
export async function requireOperatorUiPage(searchParams?: {
  token?: string | string[];
}): Promise<void> {
  const h = await headers();
  const headerToken =
    h.get("x-operator-token") ?? h.get("x-athlete-houze-operator-token");
  const raw = searchParams?.token;
  const token = Array.isArray(raw) ? raw[0] : raw;
  try {
    assertOperatorUiEnabled({ token, headerToken });
  } catch {
    notFound();
  }
}
