import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.tsx"],
    coverage: {
      provider: "istanbul",
      include: ["src/App.tsx"],
      thresholds: { "src/App.tsx": 60 },
    },
  },
});
