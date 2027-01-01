import { test, expect, describe } from "vite-plus/test";

import {
  readTag,
  hasClass,
  findTagEnd,
  escapeRegExp,
  getAttribute,
  escapeAttribute,
  isRawTextElement,
  decodeHtmlEntities,
} from "../../src/internal/html.js";
import {
  isHtmlResponse,
  insertBeforeHeadEnd,
  rewriteHtmlResponse,
} from "../../src/internal/response.js";
import { createTypeTableDetailsIdsMiddleware } from "../../src/type-table-details-ids/middleware.js";
import {
  addTypeTableDetailsIds,
  TYPE_TABLE_DETAILS_LINK_CLASS,
} from "../../src/type-table-details-ids/transform.js";
import { invokeMiddleware } from "../_helpers.js";

interface Row {
  link?: string;
  name: string;
  required?: boolean;
  type: string;
}

const typeTable = (rows: Row[]): string => `
<div class="not-prose my-6 rounded-blume border border-border bg-muted/30 p-1.5" data-blume-narration="skip">
  <div class="grid grid-cols-[1fr_2fr_auto] items-center gap-4 px-3 py-2 font-medium text-muted-foreground text-xs">
    <span>Prop</span>
    <span>Type</span>
    <span aria-hidden="true" class="size-3.5"></span>
  </div>
  <div class="mt-1 flex flex-col gap-1">
    ${rows
      .map(
        ({ link, name, type, required = false }) => `
    <details class="group/tt border-border border-t [[open]+&]:border-t-transparent open:rounded-blume">
      <summary class="grid cursor-pointer list-none px-3 py-2.5 [&::-webkit-details-marker]:hidden">
        <code class="break-words font-mono text-accent text-xs">
          ${name}${required ? "" : "?"}
        </code>
        ${
          link === undefined
            ? `<code class="break-words font-mono text-foreground text-xs">${type}</code>`
            : `<a class="break-words font-mono text-foreground text-xs" href="${link}">${type}</a>`
        }
        <svg aria-hidden="true"></svg>
      </summary>
      <div class="border-border border-t px-3 py-3 text-xs">
        <div>
          <span>Type</span>
          <code class="break-words font-mono text-foreground">${type}</code>
        </div>
      </div>
    </details>`,
      )
      .join("")}
  </div>
</div>
`;

describe("addTypeTableDetailsIds", () => {
  test("type の先頭の [#id] を details の id に使う", () => {
    // 準備
    const html = typeTable([
      {
        name: "label",
        type: "[#prop-label]string",
        required: true,
      },
      {
        name: "description",
        type: "[#prop-description]string",
      },
    ]);

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="prop-label"');
    expect(result).toContain('id="prop-description"');
    expect(result).toMatch(
      /<a class="blume-type-table-details-link" href="#prop-label">\s*label\s*<\/a>/,
    );
    expect(result).toMatch(
      /<a class="blume-type-table-details-link" href="#prop-description">\s*description\?\s*<\/a>/,
    );
    expect(result).not.toContain("[#prop-label]");
    expect(result).not.toContain("[#prop-description]");
  });

  test("マーカーの後ろの空白を type に残さない", () => {
    // 準備
    const html = typeTable([
      {
        name: "label",
        type: "[#prop-label] string | number",
      },
    ]);

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="prop-label"');
    expect(result).toContain(">string | number</code>");
  });

  test("マーカーがない type には id を付けない", () => {
    // 準備
    const html = typeTable([
      {
        name: "label",
        type: "string",
      },
    ]);

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).not.toContain(" id=");
    expect(result).toContain(">string</code>");
  });

  test("typeDescriptionLink の属性を保ったままマーカーを取り除く", () => {
    // 準備
    const html = typeTable([
      {
        link: "/types/string",
        name: "label",
        type: "[#prop-label]string",
      },
    ]);

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="prop-label"');
    expect(result).toContain('href="/types/string"');
    expect(result).toContain('href="#prop-label"');
    expect(result).not.toContain("[#prop-label]");
  });

  test("すでに id がある details 要素の id は変更しない", () => {
    // 準備
    const html = typeTable([
      {
        name: "label",
        type: "[#prop-label]string",
      },
    ]).replace('<details class="group/tt', '<details id="existing" class="group/tt');

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="existing"');
    expect(result).not.toContain('id="prop-label"');
    expect(result).toContain('href="#existing"');
    expect(result).not.toContain("[#prop-label]");
  });

  test("プロパティ名に [#id] があっても id には使わない", () => {
    // 準備
    const html = typeTable([
      {
        name: "[#prop-name]",
        type: "string",
        required: true,
      },
    ]);

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).not.toContain(" id=");
  });

  test("TypeTable 以外の details 要素は変更しない", () => {
    // 準備
    const html = `<details class="other"><summary><code>label</code><code>[#other]string</code></summary></details>${typeTable(
      [
        {
          name: "label",
          type: "[#prop-label]string",
        },
      ],
    )}`;

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('<details class="other">');
    expect(result).toContain("[#other]");
    expect(result).toContain('id="prop-label"');
  });

  test("HTML の先頭にある details 要素も変更する", () => {
    // 準備
    const html =
      '<details class="group/tt"><summary><code>label</code><code>[#prop-label]string</code></summary></details>';

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="prop-label"');
    expect(result).toContain('href="#prop-label"');
  });

  test("コメントや script 要素の中の details は変更しない", () => {
    // 準備
    const html = `<!-- <details class="group/tt"><summary><code>c</code><code>[#in-comment]string</code></summary></details> -->${typeTable(
      [
        {
          name: "label",
          type: "[#prop-label]string",
        },
      ],
    )}<script>const html = \`${typeTable([
      {
        name: "inside",
        type: "[#prop-inside]string",
      },
    ])}\`;</script>`;

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="prop-label"');
    expect(result).not.toContain('id="in-comment"');
    expect(result).not.toContain('id="prop-inside"');
  });

  test("不完全な details や空のプロパティ名を安全にスキップする", () => {
    // 準備
    const html = [
      '<details class="group/tt">no summary</details>',
      '<details class="group/tt"><summary>no code</summary></details>',
      '<details class="group/tt"><summary><code>only-name</code></summary></details>',
      '<details class="group/tt"><summary><code>   </code><code>[#blank]string</code></summary></details>',
      '<details class="group/tt"><summary>unclosed',
    ].join("");

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="blank"');
    expect(result).toContain("<code>   </code>");
  });

  test("id 属性としてエスケープする", () => {
    // 準備
    const html = typeTable([
      {
        name: "label",
        type: "[#a&amp;b]string",
      },
    ]);

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toContain('id="a&amp;b"');
    expect(result).toContain('href="#a&amp;b"');
    expect(result).toContain(">string</code>");
  });

  test("TypeTable がなければそのまま返す", () => {
    // 準備
    const html = "<html><body><details>text</details></body></html>";

    // 実行
    const result = addTypeTableDetailsIds(html);

    // 検証
    expect(result).toBe(html);
  });
});

describe("internal helpers", () => {
  test("数値参照や名前付き HTML エンティティをデコードする", () => {
    // 実行
    const decoded = decodeHtmlEntities("&#65;&#x42;&lt;&gt;&unknown;&#99999999;");

    // 検証
    expect(decoded).toBe("AB<>&unknown;&#99999999;");
  });

  test("属性値内の引用符や閉じないタグを安全に処理する", () => {
    // 実行
    const quotedEnd = findTagEnd('<div data-x="a>b">ok</div>', 1);
    const unclosedEnd = findTagEnd("<div", 1);
    const attr = getAttribute(" data-flag id='my-id' bare=123", "id");
    const invalidTag = readTag("<>", 0, 1);

    // 検証
    expect(quotedEnd).toBe(17);
    expect(unclosedEnd).toBe(-1);
    expect(attr).toBe("my-id");
    expect(invalidTag).toBeUndefined();
  });

  test("</head> がない HTML やボディなしレスポンスをそのまま返す", async () => {
    // 準備
    const noHead = insertBeforeHeadEnd("<div>hello</div>", "<style></style>");
    const emptyResponse = new Response(null, {
      status: 204,
      headers: { "content-type": "text/html" },
    });

    // 実行
    const rewritten = await rewriteHtmlResponse(emptyResponse, () => "changed");

    // 検証
    expect(noHead).toBe("<div>hello</div>");
    expect(rewritten).toBe(emptyResponse);
  });
});

describe("createTypeTableDetailsIdsMiddleware", () => {
  test("HTML の TypeTable に id を付け、リンク用のスタイルを追加する", async () => {
    // 準備
    const html = `<html><head></head><body>${typeTable([
      {
        name: "label",
        type: "[#prop-label]string",
      },
    ])}</body></html>`;
    const input = new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-length": String(html.length),
      },
    });

    // 実行
    const response = await invokeMiddleware(
      createTypeTableDetailsIdsMiddleware(),
      "https://example.com/",
      input,
    );
    const body = await response.text();

    // 検証
    expect(body).toContain('id="prop-label"');
    expect(body).toContain('class="blume-type-table-details-link"');
    expect(body).toContain("<style data-blume-type-table-details-ids>");
    expect(body).toContain(".blume-type-table-details-link {");
    expect(body).toContain("text-decoration: inherit;");
    expect(response.headers.get("content-length")).toBeNull();
  });

  test("マーカーがない場合はリンク用のスタイルを追加しない", async () => {
    // 準備
    const html = `<html><head></head><body>${typeTable([
      {
        name: "label",
        type: "string",
      },
    ])}</body></html>`;
    const input = new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "content-length": String(html.length),
      },
    });

    // 実行
    const response = await invokeMiddleware(
      createTypeTableDetailsIdsMiddleware(),
      "https://example.com/",
      input,
    );
    const body = await response.text();

    // 検証
    expect(body).not.toContain("<style data-blume-type-table-details-ids>");
    expect(response.headers.get("content-length")).toBe(String(html.length));
  });

  test("HTML 以外はそのまま通す", async () => {
    // 準備
    const input = new Response('{"ok":true}', {
      headers: { "content-type": "application/json" },
    });

    // 実行
    const response = await invokeMiddleware(
      createTypeTableDetailsIdsMiddleware(),
      "https://example.com/api",
      input,
    );

    // 検証
    expect(await response.text()).toBe('{"ok":true}');
  });
});

describe("HTML ユーティリティとレスポンス変換の境界", () => {
  test("isRawTextElement・escapeRegExp・findTagEnd・readTag・getAttribute・hasClass の境界", () => {
    expect(isRawTextElement("style")).toBe(true);
    expect(isRawTextElement("textarea")).toBe(true);
    expect(isRawTextElement("title")).toBe(true);
    expect(isRawTextElement("div")).toBe(false);

    expect(escapeRegExp("a.b+c*")).toBe(String.raw`a\.b\+c\*`);
    expect(findTagEnd("<div title='a>b'>", 1)).toBe(16);
    expect(findTagEnd("<div title='unclosed", 1)).toBe(-1);
    expect(readTag("prefix<div", 0, 10)).toBeUndefined();

    expect(getAttribute(' DATA-ID="abc" ', "data-id")).toBe("abc");
    expect(getAttribute(" open ", "open")).toBe("");
    expect(hasClass('class="a   b"', "b")).toBe(true);
    expect(hasClass("", "b")).toBe(false);
  });

  test("decodeHtmlEntities と escapeAttribute がすべてのエンティティと境界を処理する", () => {
    expect(decodeHtmlEntities("&apos;&nbsp;&quot;&amp;&LT;&GT;")).toBe("'\u00a0\"&<>");
    expect(decodeHtmlEntities("&#0;&#x10ffff;&#x110000;&unknown;")).toBe(
      "\u0000\u{10ffff}&#x110000;&unknown;",
    );
    expect(escapeAttribute('a&b&"c""<d><e>>')).toBe(
      "a&amp;b&amp;&quot;c&quot;&quot;&lt;d&gt;&lt;e&gt;&gt;",
    );
  });

  test("isHtmlResponse・insertBeforeHeadEnd・rewriteHtmlResponse のエッジケース", async () => {
    expect(isHtmlResponse(new Response("hi"))).toBe(false);
    expect(isHtmlResponse(new Response("hi", { headers: { "content-type": "text/plain" } }))).toBe(
      false,
    );
    expect(isHtmlResponse(new Response("hi", { headers: { "content-type": "text/html" } }))).toBe(
      true,
    );

    expect(insertBeforeHeadEnd("<html><body>no head</body></html>", "<style/>")).toBe(
      "<html><body>no head</body></html>",
    );

    const noBody204 = new Response(null, {
      status: 204,
      headers: { "content-type": "text/html" },
    });
    expect(await rewriteHtmlResponse(noBody204, () => "changed")).toBe(noBody204);

    const noBody200 = new Response(null, {
      status: 200,
      headers: { "content-type": "text/html" },
    });
    expect(await rewriteHtmlResponse(noBody200, () => "changed")).toBe(noBody200);

    const plain = new Response("hello", { headers: { "content-type": "text/plain" } });
    expect(await rewriteHtmlResponse(plain, () => "changed")).toBe(plain);
  });
});

describe("addTypeTableDetailsIds の大文字タグ・空白・コメント・未閉じタグ境界", () => {
  test("大文字タグ・プロパティ名の前後空白・本文中の複数マーカーを正しく処理する", () => {
    const html =
      '<details class="group/tt">' +
      "<SUMMARY><CODE>  myProp  </CODE> <CODE>[#prop-id] string</CODE></SUMMARY>" +
      "<div><CODE>[#prop-id] first</CODE><A>[#prop-id] second</A></div>" +
      "</details>";

    const result = addTypeTableDetailsIds(html);

    expect(result).toContain('<details class="group/tt" id="prop-id">');
    expect(result).toContain(
      `<code>  <a class="${TYPE_TABLE_DETAILS_LINK_CLASS}" href="#prop-id">myProp</a>  </code>`,
    );
    expect(result).toContain("<CODE>string</CODE>");
    expect(result).toContain("<div><CODE>first</CODE><A>second</A></div>");
  });

  test("型セル先頭以外のマーカーは変換しない", () => {
    const html =
      '<details class="group/tt"><summary><code>name</code><code>string [#not-start]</code></summary></details>';
    expect(addTypeTableDetailsIds(html)).toBe(html);
  });

  test("コメント内・raw text 要素内・非 details 要素・未閉じコメントや未閉じタグを安全に処理する", () => {
    const ignored =
      '<!-- <details class="group/tt"><summary><code>a</code><code>[#c1] T</code></summary></details> -->' +
      '<style><details class="group/tt"><summary><code>b</code><code>[#c2] T</code></summary></details></style>' +
      '<div class="group/tt"><summary><code>c</code><code>[#c3] T</code></summary></div>' +
      '<details class="group/tt"><summary><code>ok</code><code>[#real] T</code></summary></details>' +
      '<details class="group/tt"><summary><code>d</code><code>[#c4] T</code></summary>' +
      "<!-- unclosed";

    const result = addTypeTableDetailsIds(ignored);

    expect(result).not.toContain('id="c1"');
    expect(result).not.toContain('id="c2"');
    expect(result).not.toContain('id="c3"');
    expect(result).not.toContain('id="c4"');
    expect(result).toContain('id="real"');
    expect(result.endsWith("<!-- unclosed")).toBe(true);
  });

  test("未閉じタグで終わる HTML や group/tt を含まない HTML をそのまま返す", () => {
    const noClass = "<div>plain</div>";
    expect(addTypeTableDetailsIds(noClass)).toBe(noClass);

    const unclosedTag = '<div class="group/tt" title="open';
    expect(addTypeTableDetailsIds(unclosedTag)).toBe(unclosedTag);
  });
});
