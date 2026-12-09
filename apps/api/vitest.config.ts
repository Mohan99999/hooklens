import { defineConfig } from "vitest/config";

// Integration test files share one database and empty it, so they must not run in parallel.
export default defineConfig({ test: { include: ["tests/**/*.test.ts"], fileParallelism: false } });
