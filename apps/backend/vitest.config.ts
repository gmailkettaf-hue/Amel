import { defineWorkersConfig } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig({
  test: {
    include: ["src/**/*.test.ts"],
    poolOptions: {
      workers: {
        wrangler: { configPath: "./wrangler.toml" },
      },
    },
    coverage: {
      provider: "v8",
      include: [
        "src/**/*.ts",
        "../../shared/schemas/src/**/*.ts",
        "../../shared/errors/src/**/*.ts",
        "../../shared/logging/src/**/*.ts",
      ],
      thresholds: {
        "../../shared/schemas/src/**/*.ts": 100,
        "../../shared/errors/src/**/*.ts": 90,
        "../../shared/logging/src/**/*.ts": 90,
      },
    },
  },
});
