// The two pages CPython's `http.server` writes itself, in its text and markup: the error page of
// `send_error` and the directory listing of `list_directory`.

// `http.HTTPStatus`'s phrase and description for every status the server answers with a page.
const STATUS_TEXT: Record<number, { phrase: string; explain: string }> = {
  404: { phrase: 'Not Found', explain: 'Nothing matches the given URI' },
  500: { phrase: 'Internal Server Error', explain: 'Server got itself in trouble' },
  501: { phrase: 'Not Implemented', explain: 'Server does not support this operation' },
};

// `html.escape(text, quote=False)`.
export function escapeHtml(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// `urllib.parse.quote(text)`: everything but letters, digits, `_.-~`, and `/` is percent-encoded.
export function quote(text: string): string {
  return encodeURIComponent(text)
    .replaceAll('%2F', '/')
    .replaceAll(/[!'()*]/g, (character) => `%${character.codePointAt(0)!.toString(16).toUpperCase()}`);
}

// The message python logs and shows when a caller gives none: the status's phrase.
export function statusPhrase(code: number): string {
  return STATUS_TEXT[code]?.phrase ?? '???';
}

export function errorPage(code: number, message: string): string {
  const explain = STATUS_TEXT[code]?.explain ?? '???';
  return `<!DOCTYPE HTML>
<html lang="en">
    <head>
        <meta charset="utf-8">
        <style type="text/css">
            :root {
                color-scheme: light dark;
            }
        </style>
        <title>Error response</title>
    </head>
    <body>
        <h1>Error response</h1>
        <p>Error code: ${code}</p>
        <p>Message: ${escapeHtml(message)}.</p>
        <p>Error code explanation: ${code} - ${escapeHtml(explain)}.</p>
    </body>
</html>
`;
}

export type ListingEntry = { name: string; directory: boolean };

// `displayPath` is the decoded request path; entries arrive already filtered and sorted.
export function listingPage(displayPath: string, entries: ListingEntry[]): string {
  const title = `Directory listing for ${escapeHtml(displayPath)}`;
  const lines = [
    '<!DOCTYPE HTML>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<style type="text/css">\n:root {\ncolor-scheme: light dark;\n}\n</style>',
    `<title>${title}</title>\n</head>`,
    `<body>\n<h1>${title}</h1>`,
    '<hr>\n<ul>',
    ...entries.map((entry) => {
      const name = entry.directory ? `${entry.name}/` : entry.name;
      return `<li><a href="${quote(name)}">${escapeHtml(name)}</a></li>`;
    }),
    '</ul>\n<hr>\n</body>\n</html>\n',
  ];
  return lines.join('\n');
}
