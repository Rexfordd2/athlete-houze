import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db/client";
import { requireApiAthleteWrite } from "@/lib/auth/api-guards";
import { CSV_MAX_BYTES } from "@/lib/integrations/external/csv";
import { importExternalFileForAthlete } from "@/lib/integrations/external/store";
import { externalErrorResponse } from "@/lib/integrations/external/http";

export const dynamic = "force-dynamic";

const fieldsSchema = z.object({
  athleteId: z.string().uuid(),
  provider: z.string().min(1).max(40),
  kind: z.string().min(1).max(40),
});

/**
 * The athlete (or an owner with consent rights) uploads a CSV exported from
 * OVR, Hudl, MaxPreps or Opendorse. The file is read once and not stored.
 */
export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Send the file as a form upload." }, { status: 400 });
  }
  const fields = fieldsSchema.safeParse({
    athleteId: form.get("athleteId"),
    provider: form.get("provider"),
    kind: form.get("kind"),
  });
  const file = form.get("file");
  if (!fields.success || !(file instanceof Blob)) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
  if (file.size === 0 || file.size > CSV_MAX_BYTES) {
    return NextResponse.json({ error: "The file must be a CSV under 2 MB." }, { status: 413 });
  }

  try {
    const access = await requireApiAthleteWrite(fields.data.athleteId, "consent");
    const text = await file.text();
    const outcome = await importExternalFileForAthlete(db, {
      athleteId: fields.data.athleteId,
      provider: fields.data.provider,
      kind: fields.data.kind,
      text,
      userId: access.user.id,
    });
    return NextResponse.json(outcome, { status: outcome.result.ok ? 200 : 422 });
  } catch (error) {
    return externalErrorResponse(error, request);
  }
}
