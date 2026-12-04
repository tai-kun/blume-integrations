import {
  readTag,
  hasClass,
  findTagEnd,
  escapeRegExp,
  getAttribute,
  findClosingTag,
  escapeAttribute,
  isRawTextElement,
  decodeHtmlEntities,
} from "../internal/html.js";

// Blume の TypeTable は 1 行ごとの details 要素に `group/tt` クラスを付与します。
const TYPE_TABLE_DETAILS_CLASS = "group/tt";

/**
 * プロパティ名を包むリンクに付けるクラス名です。
 */
export const TYPE_TABLE_DETAILS_LINK_CLASS = "blume-type-table-details-link";

interface Summary {
  content: string;
  contentEnd: number;
  contentStart: number;
  end: number;
}

interface Cell {
  attributes: string;
  content: string;
  end: number;
  start: number;
  tag: string;
}

interface Marker {
  id: string;
  length: number;
  text: string;
}

const findSummary = (detailsHtml: string): Summary | undefined => {
  const openTag = /<summary\b[^>]*>/i.exec(detailsHtml);
  if (openTag?.index === undefined) {
    return undefined;
  }

  const contentStart = openTag.index + openTag[0].length;
  const closingTag = findClosingTag(detailsHtml, "summary", contentStart);
  if (closingTag === undefined) {
    return undefined;
  }

  return {
    end: closingTag.end,
    content: detailsHtml.slice(contentStart, closingTag.start),
    contentEnd: closingTag.start,
    contentStart,
  };
};

const findNameCell = (summary: string): Cell | undefined => {
  const match = /<code\b([^>]*)>([\s\S]*?)<\/code>/i.exec(summary);
  if (match?.index === undefined || match[1] === undefined || match[2] === undefined) {
    return undefined;
  }

  return {
    end: match.index + match[0].length,
    tag: "code",
    start: match.index,
    content: match[2],
    attributes: match[1],
  };
};

const findTypeCell = (summary: string, from: number): Cell | undefined => {
  const match = /<(code|a)\b([^>]*)>([\s\S]*?)<\/\1>/i.exec(summary.slice(from));
  if (
    match?.index === undefined ||
    match[1] === undefined ||
    match[2] === undefined ||
    match[3] === undefined
  ) {
    return undefined;
  }

  return {
    end: from + match.index + match[0].length,
    tag: match[1],
    start: from + match.index,
    content: match[3],
    attributes: match[2],
  };
};

const findMarker = (typeContent: string): Marker | undefined => {
  const match = /^\s*\[#([^\]\s]+)\]\s*/.exec(typeContent);
  if (match?.[1] === undefined) {
    return undefined;
  }

  return {
    id: match[1],
    text: `[#${match[1]}]`,
    length: match[0].length,
  };
};

const linkPropertyName = (name: string, id: string): string => {
  const label = name.trim();
  if (label === "") {
    return name;
  }

  const leading = name.slice(0, name.length - name.trimStart().length);
  const trailing = name.slice(name.trimEnd().length);

  return `${leading}<a class="${TYPE_TABLE_DETAILS_LINK_CLASS}" href="${escapeAttribute(`#${id}`)}">${label}</a>${trailing}`;
};

const removeMarkerFromBody = (body: string, marker: string): string => {
  const pattern = new RegExp(`(<(?:code|a)\\b[^>]*>\\s*)${escapeRegExp(marker)}\\s*`, "gi");

  // oxlint-disable-next-line unicorn/prefer-string-replace-all -- ES2020 ターゲットのため replace を使用します。
  return body.replace(pattern, "$1");
};

const transformDetails = (detailsHtml: string): string => {
  const openTagEnd = findTagEnd(detailsHtml, 1);
  if (openTagEnd === -1) {
    return detailsHtml;
  }

  const openTag = readTag(detailsHtml, 0, openTagEnd);
  if (openTag?.name !== "details") {
    return detailsHtml;
  }

  const summary = findSummary(detailsHtml);
  if (summary === undefined) {
    return detailsHtml;
  }

  const nameCell = findNameCell(summary.content);
  if (nameCell === undefined) {
    return detailsHtml;
  }

  const typeCell = findTypeCell(summary.content, nameCell.end);
  if (typeCell === undefined) {
    return detailsHtml;
  }

  const marker = findMarker(typeCell.content);
  if (marker === undefined) {
    return detailsHtml;
  }

  const id = decodeHtmlEntities(marker.id);
  const existingId = getAttribute(openTag.attributes, "id");
  const detailsId = existingId === undefined ? id : decodeHtmlEntities(existingId);
  const summaryHtml =
    summary.content.slice(0, nameCell.start) +
    `<code${nameCell.attributes}>${linkPropertyName(nameCell.content, detailsId)}</code>` +
    summary.content.slice(nameCell.end, typeCell.start) +
    `<${typeCell.tag}${typeCell.attributes}>${typeCell.content.slice(marker.length)}</${typeCell.tag}>` +
    summary.content.slice(typeCell.end);
  const body = removeMarkerFromBody(detailsHtml.slice(summary.end), marker.text);

  let result =
    detailsHtml.slice(0, summary.contentStart) +
    summaryHtml +
    detailsHtml.slice(summary.contentEnd, summary.end) +
    body;

  if (existingId === undefined) {
    result =
      result.slice(0, openTagEnd) +
      ` id="${escapeAttribute(detailsId)}"` +
      result.slice(openTagEnd);
  }

  return result;
};

/**
 * TypeTable の details 要素に id 属性を付けます。
 *
 * @param html 変換する HTML です。
 * @returns 変換後の HTML です。
 */
export const addTypeTableDetailsIds = (html: string): string => {
  if (!html.includes(TYPE_TABLE_DETAILS_CLASS)) {
    return html;
  }

  const chunks: string[] = [];
  let cursor = 0;
  let position = 0;
  let changed = false;

  while (position < html.length) {
    const start = html.indexOf("<", position);
    if (start === -1) {
      break;
    }

    if (html.startsWith("<!--", start)) {
      const end = html.indexOf("-->", start + 4);
      position = end === -1 ? html.length : end + 3;
      continue;
    }

    const end = findTagEnd(html, start + 1);
    if (end === -1) {
      break;
    }

    const tag = readTag(html, start, end);
    if (tag === undefined) {
      position = end + 1;
      continue;
    }

    if (isRawTextElement(tag.name)) {
      position = findClosingTag(html, tag.name, end + 1)?.start ?? html.length;
      continue;
    }

    if (tag.name === "details" && hasClass(tag.attributes, TYPE_TABLE_DETAILS_CLASS)) {
      const closingTag = findClosingTag(html, "details", end + 1);
      if (closingTag === undefined) {
        position = end + 1;
        continue;
      }

      const detailsHtml = html.slice(start, closingTag.end);
      const transformed = transformDetails(detailsHtml);
      if (transformed !== detailsHtml) {
        chunks.push(html.slice(cursor, start), transformed);
        cursor = closingTag.end;
        changed = true;
      }

      position = closingTag.end;
      continue;
    }

    position = end + 1;
  }

  if (!changed) {
    return html;
  }

  chunks.push(html.slice(cursor));

  return chunks.join("");
};
