import { mergeConfig, defineConfig } from "vite-plus";

import { browserTestConfig } from "../../../.config/vite.pkg.configs.ts";

export default defineConfig(
  mergeConfig(browserTestConfig(import.meta.dirname), {
    test: {
      exclude: ["tests/**/*.server.test.ts"],
      include: ["tests/**/*.test.ts"],
      coverage: {
        exclude: [
          "src/index.ts",
          "src/**/*.d.ts",
          "src/route-by-browser-language/index.ts",
          "src/route-by-browser-language/inject-redirect.ts",
          "src/type-table-details-ids/index.ts",
        ],
        include: ["src/**/*.ts"],
        reportsDirectory: "./coverage/browser",
      },
    },
  }),
);
