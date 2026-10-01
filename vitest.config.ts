import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    setupFiles: ["./src/test/vitest-session-dir-setup.ts"],
    // Heavy dynamic imports (db schema, agents, readiness) can exceed the
    // default 5s on cold Windows runs before the first assertion runs.
    testTimeout: 30_000,
    include: [
      "src/**/*.test.ts",
      "services/recruiting-engine/tests/**/*.test.ts",
    ],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "server-only": path.resolve(__dirname, "./src/test/stubs/server-only.ts"),
    },
  },
});
