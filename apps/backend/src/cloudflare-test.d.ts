import type { readD1Migrations } from "@cloudflare/vitest-plugin";
import type { Env } from "./types";

type D1Migration = Awaited<ReturnType<typeof readD1Migrations>>[number];

declare module "cloudflare:workers" {
  interface ProvidedEnv extends Env {
    TEST_MIGRATIONS: D1Migration[];
  }
}

declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {
    TEST_MIGRATIONS: D1Migration[];
  }
}
