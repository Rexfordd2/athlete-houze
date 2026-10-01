import { createServer, type Server } from "node:http";
import { loadServiceConfig, assertRuntimeReady } from "./config.js";
import { InMemoryJobQueue } from "./job-queue.js";
import { createRequestHandler } from "./request-handler.js";

export async function startRecruitingEngineService(): Promise<Server> {
  const config = loadServiceConfig();
  const readiness = await assertRuntimeReady(config);
  if (!readiness.ready) {
    throw new Error(
      `Recruiting engine runtime is not ready (${readiness.reason ?? "unknown"})`,
    );
  }

  const jobQueue = new InMemoryJobQueue(config);
  const recovery = await jobQueue.init();
  const handleRequest = createRequestHandler({
    serviceToken: config.serviceToken,
    jobQueue,
    version: config.version,
    buildSha: config.buildSha,
    buildTime: config.buildTime,
    isReady: () => readiness.ready && jobQueue.isAcceptingJobs(),
  });

  const server = createServer((request, response) => {
    void handleRequest(request, response);
  });

  await new Promise<void>((resolve, reject) => {
    server.listen(config.port, config.host, () => resolve());
    server.on("error", reject);
  });

  console.log(
    `[recruiting-engine] listening on http://${config.host}:${config.port}`,
  );
  console.log(
    `[recruiting-engine] version ${config.version}` +
      (config.buildSha ? ` (build ${config.buildSha})` : ""),
  );
  console.log(
    "[recruiting-engine] durable filesystem job store (single replica only)",
  );
  console.log(
    `[recruiting-engine] recovered interrupted jobs: ${recovery.recoveredInterrupted}`,
  );
  console.log(
    "[recruiting-engine] work root configured (path omitted from logs)",
  );

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[recruiting-engine] received ${signal}; shutting down`);
    jobQueue.stopAcceptingJobs();
    server.close(() => {
      console.log("[recruiting-engine] HTTP server closed");
      // Allow an in-flight job a short window, then exit.
      const waitMs = jobQueue.getActiveJobId() ? 25_000 : 1_000;
      setTimeout(() => {
        process.exit(0);
      }, waitMs).unref();
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  return server;
}

void startRecruitingEngineService().catch((error) => {
  const message = error instanceof Error ? error.message : "startup_failed";
  console.error(`[recruiting-engine] fatal: ${message}`);
  process.exit(1);
});
