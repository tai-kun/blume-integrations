/* oxlint-disable quality/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- テスト用モックで Astro/Blume の巨大コンテキスト型を部分指定するため */
import type { AstroIntegration, MiddlewareHandler } from "astro";
import type { BlumeData } from "blume";

export type SetupHookParams = Parameters<
  NonNullable<AstroIntegration["hooks"]["astro:config:setup"]>
>[0];

export interface SetupParamsMock {
  addMiddleware?: (middleware: { entrypoint: string }) => void;
  config?: {
    i18n?: {
      locales: string[];
      routing: {
        prefixDefaultLocale?: boolean;
      };
      defaultLocale: string;
    };
  };
  injectRoute?: (route: { pattern: string; entrypoint: string }) => void;
}

export function asBlumeData(partial: {
  config: {
    i18n: unknown;
    basePath: string;
    versions: null;
  };
  routes: {
    path: string;
    hidden: boolean;
    locale: string;
  }[];
}): BlumeData {
  return partial as unknown as BlumeData;
}

export async function invokeMiddleware(
  handler: MiddlewareHandler,
  url: string,
  response: Response,
): Promise<Response> {
  const context = { url: new URL(url) } as unknown as Parameters<MiddlewareHandler>[0];
  const next = async () => response;
  const result = await handler(context, next);

  if (result === undefined) {
    throw new TypeError("Expected middleware to return a Response");
  }

  return result;
}

export function asSetupParams(partial: SetupParamsMock): SetupHookParams {
  return partial as unknown as SetupHookParams;
}
