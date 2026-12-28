import type { readD1Migrations } from "@cloudflare/vitest-plugin";

type D1Migration = Awaited<ReturnType<typeof readD1Migrations>>[number];

declare namespace Cloudflare {
  interface Env {
    TEST_MIGRATIONS: D1Migration[];
  }
}
