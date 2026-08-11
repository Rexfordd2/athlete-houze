import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const serviceRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: serviceRoot,
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 15 * 60 * 1000,
  },
  resolve: {
    alias: {
      "@": path.resolve(serviceRoot, "../../src"),
      "server-only": path.resolve(serviceRoot, "../../src/test/stubs/server-only.ts"),
    },
  },
});
