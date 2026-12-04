import type { MiddlewareHandler } from "astro";

import { insertBeforeHeadEnd, rewriteHtmlResponse } from "../internal/response.js";
import { addTypeTableDetailsIds, TYPE_TABLE_DETAILS_LINK_CLASS } from "./transform.js";

const TYPE_TABLE_DETAILS_LINK_STYLE = `
<style data-blume-type-table-details-ids>
  .${TYPE_TABLE_DETAILS_LINK_CLASS} {
    color: inherit;
    cursor: inherit;
    font: inherit;
    text-decoration: inherit;
  }
</style>
`;

/**
 * TypeTable の details 要素に id 属性を付ける middleware を作成します。
 *
 * @returns Astro MiddlewareHandler です。
 */
export const createTypeTableDetailsIdsMiddleware = (): MiddlewareHandler => {
  return async (_context, next) =>
    rewriteHtmlResponse(await next(), (html) => {
      const transformed = addTypeTableDetailsIds(html);

      return transformed.includes(TYPE_TABLE_DETAILS_LINK_CLASS)
        ? insertBeforeHeadEnd(transformed, TYPE_TABLE_DETAILS_LINK_STYLE)
        : transformed;
    });
};

/**
 * TypeTable の details 要素に id 属性を付けるミドルウェアハンドラーです。
 */
export const onRequest: MiddlewareHandler = createTypeTableDetailsIdsMiddleware();
