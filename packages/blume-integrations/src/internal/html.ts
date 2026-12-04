/* oxlint-disable unicorn/prefer-string-replace-all -- ES2020 ターゲットのため replace を使用します。 */
export interface HtmlTag {
  attributes: string;
  name: string;
}

export interface TagRange {
  end: number;
  start: number;
}

const RAW_TEXT_ELEMENTS: ReadonlySet<string> = new Set(["script", "style", "textarea", "title"]);

export const isRawTextElement = (name: string): boolean => RAW_TEXT_ELEMENTS.has(name);

export const escapeRegExp = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

export const findTagEnd = (html: string, from: number): number => {
  let quote: string | undefined;

  for (let index = from; index < html.length; index++) {
    const character = html[index];

    if (quote === undefined) {
      if (character === '"' || character === "'") {
        quote = character;
      } else if (character === ">") {
        return index;
      }
    } else if (character === quote) {
      quote = undefined;
    }
  }

  return -1;
};

export const readTag = (html: string, start: number, end: number): HtmlTag | undefined => {
  const match = /^<\s*([^\s/>]+)/.exec(html.slice(start, end));
  if (!match?.[1]) {
    return undefined;
  }

  return {
    name: match[1].toLowerCase(),
    attributes: html.slice(start + match[0].length, end),
  };
};

export const findClosingTag = (html: string, name: string, from: number): TagRange | undefined => {
  const pattern = new RegExp(`</\\s*${escapeRegExp(name)}\\s*>`, "gi");
  pattern.lastIndex = from;
  const match = pattern.exec(html);

  if (!match) {
    return undefined;
  }

  return {
    end: match.index + match[0].length,
    start: match.index,
  };
};

export const getAttribute = (attributes: string, name: string): string | undefined => {
  const pattern = new RegExp(
    String.raw`(?:^|\s)` +
      escapeRegExp(name) +
      "(?:\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'=<>`]+)))?",
    "i",
  );
  const match = pattern.exec(attributes);

  if (!match) {
    return undefined;
  }

  return match[1] ?? match[2] ?? match[3] ?? "";
};

export const hasClass = (attributes: string, className: string): boolean =>
  (getAttribute(attributes, "class") ?? "").split(/\s+/).includes(className);

const NAMED_ENTITIES: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["apos", "'"],
  ["gt", ">"],
  ["lt", "<"],
  ["nbsp", "\u00a0"],
  ["quot", '"'],
]);

export const decodeHtmlEntities = (value: string): string =>
  value.replace(
    /&(?:#(\d+)|#x([\da-f]+)|([a-z][\da-z]+));/gi,
    (
      entity: string,
      decimal: string | undefined,
      hexadecimal: string | undefined,
      named: string | undefined,
    ) => {
      if (decimal !== undefined || hexadecimal !== undefined) {
        const codePoint = Number.parseInt(
          decimal ?? hexadecimal ?? "",
          hexadecimal === undefined ? 10 : 16,
        );
        if (Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10_ff_ff) {
          return String.fromCodePoint(codePoint);
        }

        return entity;
      }

      return NAMED_ENTITIES.get((named ?? "").toLowerCase()) ?? entity;
    },
  );

export const escapeAttribute = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
