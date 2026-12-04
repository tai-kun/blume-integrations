const BODYLESS_STATUSES: ReadonlySet<number> = new Set([101, 204, 205, 304]);

export const isHtmlResponse = (response: Response): boolean =>
  (response.headers.get("content-type") ?? "").includes("text/html");

export const insertBeforeHeadEnd = (html: string, markup: string): string =>
  html.includes("</head>") ? html.replace("</head>", `${markup}</head>`) : html;

export const rewriteHtmlResponse = async (
  response: Response,
  transform: (html: string) => string,
): Promise<Response> => {
  if (
    !isHtmlResponse(response) ||
    response.body === null ||
    BODYLESS_STATUSES.has(response.status)
  ) {
    return response;
  }

  const html = await response.text();
  const transformed = transform(html);
  const headers = new Headers(response.headers);

  if (transformed !== html) {
    headers.delete("content-length");
  }

  return new Response(transformed, {
    status: response.status,
    headers,
    statusText: response.statusText,
  });
};
