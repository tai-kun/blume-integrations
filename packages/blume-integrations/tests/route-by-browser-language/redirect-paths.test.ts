import { test, expect, describe } from "vite-plus/test";

import {
  getRedirectPaths,
  getLocaleRedirect,
  renderLocaleRedirectScript,
} from "../../src/route-by-browser-language/redirect-paths.js";
import { asBlumeData } from "../_helpers.js";

const i18n = {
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
} as const;

const route = (path: string, locale: string, hidden = false) => ({
  path,
  hidden,
  locale,
});

const createData = (
  overrides: {
    i18n?:
      | typeof i18n
      | (Omit<typeof i18n, "hideDefaultLocalePrefix"> & { hideDefaultLocalePrefix: boolean })
      | null;
    routes?: ReturnType<typeof route>[];
    basePath?: string;
  } = {},
) =>
  asBlumeData({
    config: {
      i18n: overrides.i18n === undefined ? i18n : overrides.i18n,
      basePath: overrides.basePath ?? "",
      versions: null,
    },
    routes: overrides.routes ?? [],
  });

describe("getRedirectPaths", () => {
  test("i18n がない場合は空配列を返す", () => {
    // 準備
    const data = createData({ i18n: null });

    // 実行
    const paths = getRedirectPaths(data);

    // 検証
    expect(paths).toEqual([]);
  });

  test("デフォルトロケールのプレフィックスを隠していない場合は空配列を返す", () => {
    // 準備
    const data = createData({
      i18n: {
        ...i18n,
        hideDefaultLocalePrefix: false,
      },
    });

    // 実行
    const paths = getRedirectPaths(data);

    // 検証
    expect(paths).toEqual([]);
  });

  test("デフォルトロケールのページごとに、プレフィックス付きの別名 URL を作る", () => {
    // 準備
    const data = createData({
      routes: [
        route("/", "ja"),
        route("/guide", "ja"),
        route("/en", "en"),
        route("/en/guide", "en"),
      ],
    });

    // 実行
    const paths = getRedirectPaths(data);

    // 検証
    expect(paths).toEqual([
      {
        props: {
          targets: [
            {
              code: "ja",
              href: "/",
              label: "日本語",
            },
          ],
          basePath: "",
        },
        params: { slug: undefined },
      },
      {
        props: {
          targets: [
            {
              code: "ja",
              href: "/guide",
              label: "日本語",
            },
          ],
          basePath: "",
        },
        params: { slug: "guide" },
      },
    ]);
  });

  test("デフォルトロケール以外のページ・非表示ページ・ベースパス外ページは対象外にする", () => {
    // 準備
    const data = createData({
      routes: [
        route("/docs/en/guide", "en"),
        route("/docs/hidden", "ja", true),
        route("/other/guide", "ja"),
        route("/docs/fr/guide", "fr"),
      ],
      basePath: "/docs",
    });

    // 実行
    const paths = getRedirectPaths(data);

    // 検証
    expect(paths).toEqual([]);
  });

  test("デプロイ先のベースパスを URL に含める", () => {
    // 準備
    const data = createData({
      routes: [route("/guide", "ja"), route("/en/guide", "en")],
    });

    // 実行
    const paths = getRedirectPaths(data, "/repo/");

    // 検証
    expect(paths[0]?.props.targets[0]?.href).toBe("/repo/guide");
  });

  test("Blume のベースパスを別名 URL のパラメーターと転送先に含める", () => {
    // 準備
    const data = createData({
      routes: [route("/docs/guide", "ja"), route("/docs/en/guide", "en")],
      basePath: "/docs",
    });

    // 実行
    const paths = getRedirectPaths(data, "/repo/");

    // 検証
    expect(paths[0]?.params.slug).toBe("docs/guide");
    expect(paths[0]?.props.targets[0]?.href).toBe("/repo/docs/guide");
  });
});

describe("getLocaleRedirect", () => {
  test("i18n がない場合は undefined を返す", () => {
    // 準備
    const data = createData({ i18n: null });

    // 実行
    const result = getLocaleRedirect(data, "/guide");

    // 検証
    expect(result).toBeUndefined();
  });

  test("デフォルトロケールのページから、そのページを配信するロケールへの転送先を作る", () => {
    // 準備
    const data = createData({
      routes: [route("/guide", "ja"), route("/en/guide", "en")],
    });

    // 実行
    const result = getLocaleRedirect(data, "/guide");
    const cachedResult = getLocaleRedirect(data, "/guide");

    // 検証
    expect(result).toEqual({
      locales: ["ja", "en"],
      targets: { en: "/en/guide" },
      defaultLocale: "ja",
      fallbackLocale: "ja",
    });
    expect(cachedResult).toEqual(result);
  });

  test("サイトのルートを転送先にする", () => {
    // 準備
    const data = createData({
      routes: [route("/", "ja"), route("/en", "en")],
    });

    // 実行
    const result = getLocaleRedirect(data, "/");

    // 検証
    expect(result?.targets).toEqual({ en: "/en" });
  });

  test("デフォルトロケール以外のページでは undefined を返す", () => {
    // 準備
    const data = createData({
      routes: [route("/guide", "ja"), route("/en/guide", "en")],
    });

    // 実行
    const result = getLocaleRedirect(data, "/en/guide");

    // 検証
    expect(result).toBeUndefined();
  });

  test("転送先のロケールがない場合は undefined を返す", () => {
    // 準備
    const data = createData({
      routes: [route("/guide", "ja")],
    });

    // 実行
    const result = getLocaleRedirect(data, "/guide");

    // 検証
    expect(result).toBeUndefined();
  });

  test("非表示ページでは undefined を返す", () => {
    // 準備
    const data = createData({
      routes: [route("/hidden", "ja", true), route("/en/hidden", "en")],
    });

    // 実行
    const result = getLocaleRedirect(data, "/hidden");

    // 検証
    expect(result).toBeUndefined();
  });

  test("バージョン付きの URL を転送先に含める", () => {
    // 準備
    const data = createData({
      routes: [route("/v1/guide", "ja"), route("/en/v1/guide", "en")],
    });

    // 実行
    const result = getLocaleRedirect(data, "/v1/guide");

    // 検証
    expect(result?.targets).toEqual({ en: "/en/v1/guide" });
  });

  test("デプロイ先と Blume のベースパスを URL に含める", () => {
    // 準備
    const data = createData({
      routes: [route("/docs/guide", "ja"), route("/docs/en/guide", "en")],
      basePath: "/docs",
    });

    // 実行
    const result = getLocaleRedirect(data, "/docs/guide", "/repo/");

    // 検証
    expect(result?.targets).toEqual({ en: "/repo/docs/en/guide" });
  });

  test("末尾のスラッシュを無視する", () => {
    // 準備
    const data = createData({
      routes: [route("/guide", "ja"), route("/en/guide", "en")],
    });

    // 実行
    const result = getLocaleRedirect(data, "/guide/");

    // 検証
    expect(result?.targets).toEqual({ en: "/en/guide" });
  });
});

describe("renderLocaleRedirectScript", () => {
  test("HTML を壊さないよう < をエスケープした script タグを生成する", () => {
    // 準備
    const redirect = {
      locales: ["ja", "en"],
      targets: { en: "/en/</script>" },
      defaultLocale: "ja",
      fallbackLocale: "ja",
    };

    // 実行
    const script = renderLocaleRedirectScript(redirect);

    // 検証
    expect(script).toContain("<script data-locale-redirect>");
    expect(script).toContain(String.raw`\u003c/script>`);
    expect(script.endsWith("</script>")).toBe(true);
  });
});

describe("境界ケースの正規化とフィルタリング", () => {
  test("未知ロケール・basePath 外・プレフィックス不一致ルートを除外し多段スラッグを保持する", () => {
    const data = createData({
      routes: [
        route("/docs", "ja"),
        route("/docs/guides/intro", "ja"),
        route("/docs/en/guides/intro", "en"),
        route("/docs/fr/guides/intro", "fr"),
        route("/other/guides/intro", "ja"),
        route("/docs/wrong/guides/intro", "en"),
      ],
      basePath: "/docs",
    });

    const redirect = getLocaleRedirect(data, "/docs/guides/intro///", "/site///");
    expect(redirect?.targets).toEqual({ en: "/site/docs/en/guides/intro" });

    // 同一 data に対する 2 回目の参照でもキャッシュから同一結果を返す
    const cached = getLocaleRedirect(data, "/docs/guides/intro", "/site///");
    expect(cached?.targets).toEqual({ en: "/site/docs/en/guides/intro" });

    const paths = getRedirectPaths(data, "/site///");
    expect(paths.map((p) => p.params.slug)).toEqual(["docs", "docs/guides/intro"]);
  });

  test("ルートパス / や複数先頭・末尾スラッシュの deployBase を正規化する", () => {
    const data = createData({
      routes: [route("/", "ja"), route("/en", "en"), route("//nested///", "ja")],
      basePath: "",
    });

    const paths = getRedirectPaths(data, "/app///");
    expect(paths[0]?.params.slug).toBeUndefined();
    expect(paths[0]?.props.targets[0]?.href).toBe("/app/");
    expect(paths[1]?.params.slug).toBe("nested");
  });

  test("renderLocaleRedirectScript は複数の < をすべてエスケープする", () => {
    const script = renderLocaleRedirectScript({
      locales: ["ja", "en"],
      targets: { en: "/en/<<a>><b>" },
      defaultLocale: "ja",
      fallbackLocale: "ja",
    });

    expect(script).toContain(String.raw`\u003c\u003ca>>\u003cb>`);
  });
});
