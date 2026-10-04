export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  // `next build` sets NODE_ENV=production while compiling. The runtime server
  // still refuses a forced-on rehearsal; the compiler is not that server.
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { assertRecruitingTransferStartup } = await import(
    "@/lib/recruiting-transfer/rehearsal-gate"
  );
  assertRecruitingTransferStartup();
}
