import { defineConfig } from "vite-plus";

export default defineConfig({
  pack: {
    dts: {
      generator: "oxc",
      sourcemap: true,
    },
    deps: {
      neverBundle: [/^node:/, "blume:data"],
    },
    entry: ["../src/**/*.ts", "!../src/types/**"],
    format: ["esm"],
    outDir: "../dist",
    target: "es2020",
    platform: "neutral",
    tsconfig: "tsconfig.build.json",
    unbundle: true,
    sourcemap: true,
    fixedExtension: false,
  },
});
