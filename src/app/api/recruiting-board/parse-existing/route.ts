import { NextResponse } from "next/server";
import { parseWeeklyPackageFromDir } from "@/lib/recruiting-board/parse-weekly-package";
import { gatePackageForClient } from "@/lib/recruiting-board/safety-gates";
import { redactErrorForClient } from "@/lib/dev/mvp-guards";

/** Dev/demo helper: parse existing engine outputs without running Python. */
export async function GET() {
  try {
    const pkg = await parseWeeklyPackageFromDir();
    return NextResponse.json(
      gatePackageForClient("demo-existing-package", "completed", "done", pkg, []),
    );
  } catch (error) {
    return NextResponse.json(
      { error: redactErrorForClient(error, "Could not parse existing package.") },
      { status: 500 },
    );
  }
}
