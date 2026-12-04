import type { BlumeData, BlumeRoute } from "blume";

/**
 * リダイレクトページが転送先として提示するロケールの情報です。
 */
export interface RedirectTarget {
  /**
   * 転送先のロケールコードです。
   */
  code: string;
  /**
   * サイトのルートからの転送先のパスです。
   */
  href: string;
  /**
   * 言語の表示名です。
   */
  label: string;
}

/**
 * リダイレクトページが受け取る props です。
 */
export interface RedirectPathProps {
  /**
   * クライアント側で転送先の URL を組み立てるためのプレフィックスです。
   */
  basePath: string;
  /**
   * 転送先の候補です。設定順に並びます。
   */
  targets: RedirectTarget[];
}

/**
 * デフォルトロケールのプレフィックス付き URL から、プレフィックスなしの URL へ転送するページです。
 */
export interface RedirectPath {
  params: {
    /**
     * ベースパスを含むルートパラメーターです。未定義の場合はデフォルトロケールのルートを表します。
     */
    slug: string | undefined;
  };
  props: RedirectPathProps;
}

/**
 * デフォルトロケールのページを、訪問者の言語に合わせた URL へ転送するための情報です。
 */
export interface LocaleRedirect {
  /**
   * デフォルトロケールのコードです。
   */
  defaultLocale: string;
  /**
   * 言語設定に合うロケールがなかった場合のロケールです。
   */
  fallbackLocale: string | null;
  /**
   * このページを配信しているロケールのコードです。設定順に並び、デフォルトロケールを含みます。
   */
  locales: string[];
  /**
   * デフォルト以外のロケールの転送先です。キーはロケールコード、値はサイトのルートからのパスです。
   */
  targets: Record<string, string>;
}

interface ParsedRoute {
  locale: string;
  slug: string;
}

const parseRoute = (route: BlumeRoute, data: BlumeData): ParsedRoute | undefined => {
  const { i18n, basePath } = data.config;
  if (!i18n) {
    return undefined;
  }

  // Blume の `indexable` は検索設定にも左右されるため、非表示判定には `hidden` を使用します。
  if (route.hidden || !i18n.locales.some((locale) => locale.code === route.locale)) {
    return undefined;
  }

  if (route.path !== basePath && !route.path.startsWith(`${basePath}/`)) {
    return undefined;
  }

  const segments = route.path.slice(basePath.length).split("/").filter(Boolean);
  const prefixed = !(route.locale === i18n.defaultLocale && i18n.hideDefaultLocalePrefix);
  if (prefixed) {
    if (segments[0] !== route.locale) {
      return undefined;
    }

    segments.shift();
  }

  return {
    slug: segments.join("/"),
    locale: route.locale,
  };
};

const routesBySlugCache = new WeakMap<BlumeData, Map<string, Map<string, string>>>();

const collectRoutes = (data: BlumeData): Map<string, Map<string, string>> => {
  const cached = routesBySlugCache.get(data);
  if (cached !== undefined) {
    return cached;
  }

  const routesBySlug = new Map<string, Map<string, string>>();

  for (const route of data.routes) {
    const parsed = parseRoute(route, data);
    if (parsed === undefined) {
      continue;
    }

    const routesForLocale = routesBySlug.get(parsed.slug) ?? new Map<string, string>();
    routesForLocale.set(parsed.locale, route.path);
    routesBySlug.set(parsed.slug, routesForLocale);
  }

  routesBySlugCache.set(data, routesBySlug);

  return routesBySlug;
};

const normalizePath = (path: string): string => (path === "/" ? path : path.replace(/\/+$/, ""));

const getSiteBase = (data: BlumeData, deployBase: string): string =>
  `${deployBase.replace(/\/+$/, "")}${data.config.basePath}`;

const toHref = (deployBase: string, path: string): string => {
  const base = deployBase.replace(/\/+$/, "");

  return path === "/" ? `${base}/` : `${base}${path}`;
};

/**
 * Blume が生成するデフォルトロケールの URL へ、プレフィックス付きの URL から転送するリダイレクトページの一覧を作成します。
 *
 * @param data Blume がビルド時に生成する、サイト全体のデータです。
 * @param deployBase デプロイ先のベースパスです。
 * @returns プレフィックス付きの URL ごとのリダイレクトページの定義です。
 */
export const getRedirectPaths = (data: BlumeData, deployBase = ""): RedirectPath[] => {
  const { i18n } = data.config;
  if (!i18n?.hideDefaultLocalePrefix) {
    return [];
  }

  const localeLabels = new Map(i18n.locales.map((locale) => [locale.code, locale.label]));
  const siteBase = getSiteBase(data, deployBase);
  const redirects: RedirectPath[] = [];

  for (const route of data.routes) {
    const parsed = parseRoute(route, data);
    if (parsed === undefined || parsed.locale !== i18n.defaultLocale) {
      continue;
    }

    const param = normalizePath(route.path).replace(/^\/+/, "") || undefined;
    redirects.push({
      props: {
        targets: [
          {
            code: i18n.defaultLocale,
            href: toHref(deployBase, route.path),
            label: localeLabels.get(i18n.defaultLocale) ?? i18n.defaultLocale,
          },
        ],
        basePath: siteBase,
      },
      params: { slug: param },
    });
  }

  return redirects;
};

/**
 * デフォルトロケールのページを、訪問者の言語に合わせた URL へ転送するための情報を作成します。
 *
 * @param data Blume がビルド時に生成する、サイト全体のデータです。
 * @param pathname デプロイ先のベースパスを除いた、現在のページのパスです。
 * @param deployBase デプロイ先のベースパスです。
 * @returns クライアント側の転送に使う情報です。転送先がない場合は `undefined` です。
 */
export const getLocaleRedirect = (
  data: BlumeData,
  pathname: string,
  deployBase = "",
): LocaleRedirect | undefined => {
  const { i18n } = data.config;
  if (!i18n) {
    return undefined;
  }

  const path = normalizePath(pathname);
  let current: (ParsedRoute & { route: BlumeRoute }) | undefined;
  for (const route of data.routes) {
    const parsed = parseRoute(route, data);
    if (parsed !== undefined && normalizePath(route.path) === path) {
      current = {
        ...parsed,
        route,
      };
      break;
    }
  }

  if (current === undefined || current.route.hidden || current.locale !== i18n.defaultLocale) {
    return undefined;
  }

  const { slug } = current;
  const routesBySlug = collectRoutes(data);
  const routesForPage = routesBySlug.get(slug);
  if (routesForPage === undefined) {
    return undefined;
  }

  const targets: Record<string, string> = {};
  const locales: string[] = [];
  for (const locale of i18n.locales) {
    const targetPath = routesForPage.get(locale.code);
    if (targetPath === undefined) {
      continue;
    }

    locales.push(locale.code);
    if (locale.code !== i18n.defaultLocale) {
      targets[locale.code] = toHref(deployBase, targetPath);
    }
  }

  if (Object.keys(targets).length === 0) {
    return undefined;
  }

  return {
    locales,
    targets,
    defaultLocale: i18n.defaultLocale,
    fallbackLocale: i18n.fallbackLocale,
  };
};

const LOCALE_REDIRECT_CLIENT = `(redirect) => {
  const findLocale = (language) => {
    const tag = language.toLowerCase();
    return redirect.locales.find(locale => {
      const code = locale.toLowerCase();
      return tag === code || tag.startsWith(code + "-");
    });
  };

  const matchLocale = () => {
    try {
      const stored = window.localStorage.getItem("blume-locale");
      const matched = stored ? findLocale(stored) : undefined;

      if (matched) {
        return matched;
      }
    } catch {
      // ストレージへのアクセスが拒否された場合は、ブラウザーの言語設定に従います。
    }

    for (const language of window.navigator.languages ?? []) {
      const matched = findLocale(language);

      if (matched) {
        return matched;
      }
    }

    if (redirect.fallbackLocale && redirect.locales.includes(redirect.fallbackLocale)) {
      return redirect.fallbackLocale;
    }

    if (redirect.locales.includes("en")) {
      return "en";
    }

    return redirect.locales[0] ?? redirect.defaultLocale;
  };

  const locale = matchLocale();
  if (!locale || locale === redirect.defaultLocale) {
    return;
  }

  const target = redirect.targets[locale];
  if (!target) {
    return;
  }

  window.location.replace(target + window.location.search + window.location.hash);
}`;

/**
 * デフォルトロケールのページに挿入する、クライアント側の転送スクリプトを作成します。
 *
 * @param redirect 転送先情報です。
 * @returns `<script>` タグ文字列です。
 */
export const renderLocaleRedirectScript = (redirect: LocaleRedirect): string => {
  // HTML パーサーが `</script>` を誤認識しないように `<` をエスケープします。
  // oxlint-disable-next-line unicorn/prefer-string-replace-all -- ES2020 ターゲットのため replace を使用します。
  const serialized = JSON.stringify(redirect).replace(/</g, String.raw`\u003c`);

  return `<script data-locale-redirect>(${LOCALE_REDIRECT_CLIENT})(${serialized});</script>`;
};
