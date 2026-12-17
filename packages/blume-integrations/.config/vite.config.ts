import { mergeConfig, defineConfig } from "vite-plus";

import { packConfig } from "../../../.config/vite.pkg.configs.ts";

export default defineConfig(
  mergeConfig(packConfig(import.meta.dirname), {
    pack: {
      deps: {
        neverBundle: [/^node:/, "blume:data"],
      },
      entry: ["../src/**/*.ts", "!../src/types/**"],
      platform: "neutral",
      tsconfig: "tsconfig.pack.json",
      unbundle: true,
    },
  }),
);
