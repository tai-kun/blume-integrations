import { runInNewContext } from "node:vm";

import { vi, test, expect, describe, afterEach } from "vite-plus/test";

import { routeByBrowserLanguage } from "../../src/route-by-browser-language/index.js";
import { renderLocaleRedirectScript } from "../../src/route-by-browser-language/redirect-paths.js";
import { asBlumeData, asSetupParams, invokeMiddleware } from "../_helpers.js";

const mockBlumeData = asBlumeData({
  config: {
    i18n: {
      locales: [
        {
          dir: "ltr",
          code: "ja",
          label: "日本語",
        },
        {
          dir: "ltr",
          code: "en",
          label: "English",
        },
      ],
      defaultLocale: "ja",
      fallbackLocale: "ja",
      routeByBrowserLanguage: false,
      hideDefaultLocalePrefix: true,
    },
    basePath: "",
    versions: null,
  },
  routes: [
    {
      path: "/",
      hidden: false,
      locale: "ja",
    },
    {
      path: "/en",
      hidden: false,
      locale: "en",
    },
    {
      path: "/guide",
      hidden: false,
      locale: "ja",
    },
    {
      path: "/en/guide",
      hidden: false,
      locale: "en",
    },
  ],
});

vi.mock("blume:data", () => ({ default: mockBlumeData }));

afterEach(() => {
  vi.unstubAllEnvs();
});

const runRedirectScript = (
  redirect: Parameters<typeof renderLocaleRedirectScript>[0],
  options: {
    stored?: string;
    languages: string[];
  },
): string | undefined => {
  const script = renderLocaleRedirectScript(redirect);
  const code = script.slice(script.indexOf(">") + 1, script.lastIndexOf("</script>"));
  const replace = vi.fn<(url: string) => void>();
  const window = {
    location: {
      hash: "#section",
      search: "?q=1",
      replace,
    },
    navigator: {
      languages: options.languages,
    },
    localStorage: {
      getItem: () => options.stored ?? null,
    },
  };

  runInNewContext(code, { window });

  return replace.mock.calls[0]?.[0];
};

describe("renderLocaleRedirectScript のクライアント挙動", () => {
  const redirect = {
    locales: ["ja", "en"],
    targets: { en: "/en/guide" },
    defaultLocale: "ja",
    fallbackLocale: "ja",
  };

  test("保存されたロケールをブラウザーの言語より優先する", () => {
    // 実行
    const target = runRedirectScript(redirect, {
      stored: "en",
      languages: ["ja-JP"],
    });

    // 検証
    expect(target).toBe("/en/guide?q=1#section");
  });

  test("ブラウザーの言語設定に合うロケールへ転送する", () => {
    // 実行
    const stay = runRedirectScript(redirect, { languages: ["ja-JP", "en-US"] });
    const move = runRedirectScript(redirect, { languages: ["en-US"] });

    // 検証
    expect(stay).toBeUndefined();
    expect(move).toBe("/en/guide?q=1#section");
  });

  test("保存されたロケールが使えない場合はブラウザーの言語設定を使う", () => {
    // 実行
    const target = runRedirectScript(redirect, {
      stored: "unknown",
      languages: ["en-US"],
    });

    // 検証
    expect(target).toBe("/en/guide?q=1#section");
  });

  test("一致する言語がない場合はフォールバックロケールを使う", () => {
    // 実行
    const target = runRedirectScript(
      {
        ...redirect,
        locales: ["ja", "en"],
        fallbackLocale: "en",
      },
      { languages: ["fr-FR"] },
    );

    // 検証
    expect(target).toBe("/en/guide?q=1#section");
  });
});

describe("routeByBrowserLanguage", () => {
  test("転送スクリプトと、デフォルトロケールの別名ルートを登録する", async () => {
    // 準備
    const injectRoute = vi.fn<(route: { pattern: string; entrypoint: string }) => void>();
    const addMiddleware = vi.fn<(middleware: { entrypoint: string }) => void>();
    const integration = routeByBrowserLanguage();
    expect(integration.name).toBe("blume-route-by-browser-language");
    const setup = integration.hooks["astro:config:setup"];

    // 実行
    await setup?.(
      asSetupParams({
        config: {
          i18n: {
            locales: ["ja", "en"],
            routing: {},
            defaultLocale: "ja",
          },
        },
        injectRoute,
        addMiddleware,
      }),
    );

    // 検証
    expect(setup).toBeDefined();
    expect(injectRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        pattern: "/ja/[...slug]",
        prerender: true,
      }),
    );
    expect(addMiddleware).toHaveBeenCalledWith(expect.objectContaining({ order: "post" }));
    const entrypoint = addMiddleware.mock.calls[0]?.[0]?.entrypoint;
    expect(entrypoint).toMatch(/route-by-browser-language[\\/]inject-redirect\.js$/);
  });

  test("デフォルトロケールにもプレフィックスを付ける場合は別名ルートを登録しない", async () => {
    // 準備
    const injectRoute = vi.fn<(route: { pattern: string; entrypoint: string }) => void>();
    const addMiddleware = vi.fn<(middleware: { entrypoint: string }) => void>();
    const integration = routeByBrowserLanguage();
    const setup = integration.hooks["astro:config:setup"];

    // 実行
    await setup?.(
      asSetupParams({
        config: {
          i18n: {
            locales: ["ja", "en"],
            routing: { prefixDefaultLocale: true },
            defaultLocale: "ja",
          },
        },
        injectRoute,
        addMiddleware,
      }),
    );

    // 検証
    expect(injectRoute).not.toHaveBeenCalled();
  });
});

describe("inject-redirect middleware", () => {
  test("デフォルトロケールの HTML レスポンスに転送スクリプトを挿入する", async () => {
    // 準備
    const { onRequest } = await import("../../src/route-by-browser-language/inject-redirect.js");
    const htmlResponse = new Response("<html><head></head><body>guide</body></html>", {
      headers: { "content-type": "text/html; charset=utf-8" },
    });

    // 実行
    const response = await invokeMiddleware(onRequest, "https://example.com/guide", htmlResponse);
    const body = await response.text();

    // 検証
    expect(body).toContain("<script data-locale-redirect>");
    expect(body).toContain("</head>");
  });

  test("stripDeployBase がベースパスを正しく取り除く", async () => {
    // 準備
    const { stripDeployBase } =
      await import("../../src/route-by-browser-language/inject-redirect.js");

    // 実行
    const unchanged = stripDeployBase("/guide", "");
    const rootPath = stripDeployBase("/repo", "/repo/");
    const subPath = stripDeployBase("/repo/guide", "/repo/");
    const otherPath = stripDeployBase("/other/guide", "/repo/");

    // 検証
    expect(unchanged).toBe("/guide");
    expect(rootPath).toBe("/");
    expect(subPath).toBe("/guide");
    expect(otherPath).toBe("/other/guide");
  });

  test("転送対象外のページはそのまま返す", async () => {
    // 準備
    const { onRequest } = await import("../../src/route-by-browser-language/inject-redirect.js");
    const original = new Response("<html><head></head><body>en</body></html>", {
      headers: { "content-type": "text/html; charset=utf-8" },
    });

    // 実行
    const response = await invokeMiddleware(onRequest, "https://example.com/en/guide", original);

    // 検証
    expect(response).toBe(original);
  });
});

describe("routeByBrowserLanguage の設定名とベースパス境界", () => {
  test("injectRoute に redirect.astro を登録する", async () => {
    const injectRoute = vi.fn<(route: { pattern: string; entrypoint: string }) => void>();
    const addMiddleware = vi.fn();
    const integration = routeByBrowserLanguage();
    await integration.hooks["astro:config:setup"]?.(
      asSetupParams({
        config: {
          i18n: {
            locales: ["ja", "en"],
            routing: { prefixDefaultLocale: false },
            defaultLocale: "ja",
          },
        },
        injectRoute,
        addMiddleware,
      }),
    );

    expect(injectRoute).toHaveBeenCalledWith(
      expect.objectContaining({
        entrypoint: expect.stringMatching(/redirect\.astro$/),
      }),
    );
  });

  test("stripDeployBase が複数末尾スラッシュを正規化する", async () => {
    const { stripDeployBase } =
      await import("../../src/route-by-browser-language/inject-redirect.js");

    expect(stripDeployBase("/docs/guide", "/docs///")).toBe("/guide");
    expect(stripDeployBase("/guide", "///")).toBe("/guide");
  });
});
