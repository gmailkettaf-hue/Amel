import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { amalPwaPlugin } from "./amal-pwa-plugin.mjs";

const temporaryDirectories = [];

afterEach(async () => {
  await Promise.all(temporaryDirectories.splice(0).map(path => rm(path, { recursive: true, force: true })));
});

it("activates fully precached updates and checks for updates on return", async () => {
  const root = await mkdtemp(join(tmpdir(), "amal-pwa-test-"));
  temporaryDirectories.push(root);
  const plugin = amalPwaPlugin({ appId: "test" });
  plugin.configResolved({ root, build: { outDir: "dist" } });
  plugin.generateBundle({}, { "assets/app.js": { type: "asset", fileName: "assets/app.js", source: "" } });
  await plugin.closeBundle();

  const worker = await readFile(join(root, "dist", "sw.js"), "utf8");
  const registration = await readFile(join(root, "dist", "pwa-register.js"), "utf8");
  expect(worker).toContain("await self.skipWaiting()");
  expect(worker.indexOf("await cache.addAll")).toBeLessThan(worker.indexOf("await self.skipWaiting()"));
  expect(worker).toContain("self.addEventListener(\"activate\"");
  expect(worker).toContain("self.clients.claim()");
  expect(registration).toContain("registration.update()");
  expect(registration).toContain('document.visibilityState === "visible"');
  expect(registration).not.toContain("confirm(");
});
