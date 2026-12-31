import path from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      ulid: path.join(root, "test/ulid-test-shim.ts"),
    },
  },
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations(path.join(root, "migrations"));
      return {
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            APP_ENV: "test",
            JWT_SECRET: "workers-vitest-test-secret-32-characters-minimum",
          },
        },
      };
    }),
  ],
  test: {
    // All backend test files share one Miniflare D1 database; serialize files so beforeEach cleanup cannot race another file.\n    fileParallelism: false,\n    include: ["src/**/*.test.ts"],
    setupFiles: ["./test/apply-migrations.ts"],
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
        "src/modules/**/*.service.ts": { lines: 80 },
        "src/modules/**/*.routes.ts": { lines: 70 },
      },
    },
  },
});
