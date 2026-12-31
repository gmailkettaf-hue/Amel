import { amalPwaPlugin } from "../../scripts/amal-pwa-plugin.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react(), amalPwaPlugin({ appId: "core" })],
  resolve: { dedupe: ["react", "react-dom"] },
  server: { host: "0.0.0.0", proxy: { "/api": { target: "http://127.0.0.1:8787", changeOrigin: true } } },
});
