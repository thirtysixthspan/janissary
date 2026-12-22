import { marked } from 'marked';
import DOMPurify from 'dompurify';

// A `Usage:` reply is command text, not Markdown: its angle-bracket placeholders name arguments and
// must print literally rather than being read as raw HTML and dropped by the sanitizer. The reply
// may span lines: indented ones, as `question` has, or more `Usage: ` lines, as `tts` and `web` have.
function literalUsage(text: string): string {
  const lines = text.split('\n');
  const usageAt = lines.findIndex((line) => line.includes('Usage: '));
  if (usageAt === -1 || lines.slice(0, usageAt).some((line) => line.trim() !== '')) return text;
  const continues = (line: string) => line === '' || /^[ \t]/.test(line) || line.startsWith('Usage: ');
  if (lines.slice(usageAt + 1).some((line) => !continues(line))) return text;
  for (let index = usageAt; index < lines.length; index++) {
    const line = lines[index];
    const from = index === usageAt ? line.indexOf('Usage: ') : 0;
    lines[index] = `${line.slice(0, from)}${line.slice(from).replaceAll(/(?<!\\)[<>]/g, (bracket) => `\\${bracket}`)}`;
  }
  return lines.join('\n');
}

// Render Markdown text to a sanitized HTML string. Returns undefined on parse failure.
export function renderMarkdown(text: string): string | undefined {
  try {
    return DOMPurify.sanitize(marked.parse(literalUsage(text), { gfm: true, breaks: true, async: false }));
  } catch {
    return undefined;
  }
}
