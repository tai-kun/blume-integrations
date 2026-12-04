import { fileURLToPath } from "node:url";

import type { AstroIntegration } from "astro";

/**
 * TypeTable の details 要素に id 属性を付ける AstroIntegration を作成します。
 *
 * @returns AstroIntegration です。
 */
export function typeTableDetailsIds(): AstroIntegration {
  return {
    name: "blume-type-table-details-ids",
    hooks: {
      "astro:config:setup"({ addMiddleware }) {
        addMiddleware({
          order: "post",
          entrypoint: fileURLToPath(new URL("./middleware.js", import.meta.url)),
        });
      },
    },
  };
}
