import { webcrypto } from "node:crypto";
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

try {
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    writable: true,
    value: webcrypto,
  });
} catch {
  Object.defineProperty(globalThis.crypto, "getRandomValues", {
    configurable: true,
    value: webcrypto.getRandomValues.bind(webcrypto),
  });
}

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
