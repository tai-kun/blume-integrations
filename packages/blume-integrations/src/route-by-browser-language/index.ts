import { fileURLToPath } from "node:url";

import type { AstroIntegration } from "astro";

/**
 * 訪問者のブラウザー言語設定に応じて適切なロケールへ転送する AstroIntegration を作成します。
 *
 * @returns AstroIntegration です。
 */
export function routeByBrowserLanguage(): AstroIntegration {
  return {
    name: "blume-route-by-browser-language",
    hooks: {
      "astro:config:setup"({ config, injectRoute, addMiddleware }) {
        addMiddleware({
          order: "post",
          entrypoint: fileURLToPath(new URL("./inject-redirect.js", import.meta.url)),
        });

        // Blume はデフォルトロケールのプレフィックスを隠している場合だけプレフィックスなし URL を正規とするため、その場合のみ転送ルートを注入します。
        const { i18n } = config;
        const defaultLocale = i18n?.defaultLocale;
        const prefixDefaultLocale =
          typeof i18n?.routing === "object" && i18n.routing.prefixDefaultLocale === true;

        if (defaultLocale && !prefixDefaultLocale) {
          injectRoute({
            pattern: `/${defaultLocale}/[...slug]`,
            prerender: true,
            entrypoint: fileURLToPath(new URL("./redirect.astro", import.meta.url)),
          });
        }
      },
    },
  };
}
