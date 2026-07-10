import { createServer } from "node:http";
import { loadServiceConfig } from "./config.js";
import { InMemoryJobQueue } from "./job-queue.js";
import { createRequestHandler } from "./request-handler.js";

export function startRecruitingEngineService(): void {
  const config = loadServiceConfig();
  const jobQueue = new InMemoryJobQueue(config);
  const handleRequest = createRequestHandler({
    serviceToken: config.serviceToken,
    jobQueue,
    version: config.version,
    buildSha: config.buildSha,
    buildTime: config.buildTime,
  });

  const server = createServer((request, response) => {
    void handleRequest(request, response);
  });

  server.listen(config.port, config.host, () => {
    console.log(
      `[recruiting-engine] listening on http://${config.host}:${config.port}`,
    );
    console.log(
      `[recruiting-engine] version ${config.version}` +
        (config.buildSha ? ` (build ${config.buildSha})` : ""),
    );
    console.log(
      "[recruiting-engine] in-memory job queue (private-pilot only) — single replica; not horizontally scalable",
    );
    console.log(
      "[recruiting-engine] durable queue plan: docs/RECRUITING_ENGINE_DURABLE_QUEUE_PLAN.md",
    );
    console.log(
      "[recruiting-engine] work root configured (path omitted from logs)",
    );
  });
}

startRecruitingEngineService();
