import { webcrypto } from "node:crypto";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

if (typeof globalThis.crypto?.getRandomValues !== "function") {
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: webcrypto });
}

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
