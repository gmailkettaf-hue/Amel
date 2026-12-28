import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { amalPwaPlugin } from "../../scripts/amal-pwa-plugin.mjs";
export default defineConfig({plugins:[react(),amalPwaPlugin({appId:"community"})],server:{host:"0.0.0.0"}});