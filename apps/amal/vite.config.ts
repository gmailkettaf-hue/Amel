import { amalPwaPlugin } from "../../scripts/amal-pwa-plugin.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  publicDir: "../core/public",
  envPrefix: ["VITE_", "FIREBASE_WEB_API_KEY"],
  plugins: [react(), amalPwaPlugin({ appId: "amal" })],
  resolve: { dedupe: ["react", "react-dom"] },
  build: { manifest: true },
  server: {
    host: "0.0.0.0",
    proxy: { "/api": { target: "http://127.0.0.1:8787", changeOrigin: true } },
  },
});
