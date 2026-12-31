import { cp } from "node:fs/promises";
import { resolve } from "node:path";
import { amalPwaPlugin } from "../../scripts/amal-pwa-plugin.mjs";
import { defineConfig, type ResolvedConfig } from "vite";
import react from "@vitejs/plugin-react";

let outputDir = "";
let customerPublicDir = "";

const customerPublicOverlay = {
  name: "customer-public-overlay",
  apply: "build",
  configResolved(config: ResolvedConfig) {
    outputDir = resolve(config.root, config.build.outDir);
    customerPublicDir = resolve(config.root, "public");
  },
  async writeBundle() {
    // Customer also needs the shared root public assets (artisan demo media).
    // Overlay its app-owned manifest, icons, headers and Pages redirects afterwards.
    await cp(customerPublicDir, outputDir, {
      recursive: true,
      force: true,
    });
  },
};

export default defineConfig({
  publicDir: "../../public",
  plugins: [react(), customerPublicOverlay, amalPwaPlugin({ appId: "customer" })],
  server: {
    host: "0.0.0.0",
    proxy: {
      "/api": { target: "http://127.0.0.1:8787", changeOrigin: true },
    },
  },
});
