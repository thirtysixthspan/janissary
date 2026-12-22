// The keystroke that accepts opencode's highlighted permission option: a carriage return. opencode's
// permission prompt is a selected-row menu (`⇆ select  enter confirm`) whose default selection is
// `Allow once`, the one-time choice, so Enter confirms it — never the persistent `Allow always`.
export const OPENCODE_APPROVAL_KEYSTROKE = '\r';

// The heavy vertical bar opencode draws down the left edge of its permission panel.
const PANEL_BORDER = '┃';

// A rendered line with surrounding whitespace and opencode's leading panel border removed, so the
// anchors below compare against the panel's own text.
function panelText(line: string): string {
  let text = line.trim();
  while (text.startsWith(PANEL_BORDER)) text = text.slice(PANEL_BORDER.length).trimStart();
  return text;
}

// The prompt's title row, anchored to its leading text so prose that merely mentions a required
// permission never anchors a match — and opencode's later `Always allow` confirmation stage, which
// carries a different title, is never answered. The row is matched by prefix rather than for
// equality because opencode paints its sidebar into the same screen rows: beside a sidebar the
// title's row also carries the sidebar's text, far to the right of the panel.
const PERMISSION_TITLE = '△ Permission required';

function isTitleLine(text: string): boolean {
  return text.startsWith(PERMISSION_TITLE);
}

// The option row, led by the default one-time choice. `Allow always` is not required between them,
// since only `Allow once` (what Enter confirms) and `Reject` anchor the menu.
function isOptionRow(text: string): boolean {
  return text.startsWith('Allow once') && text.includes('Reject');
}

// The confirm hint opencode pins to the option row, or to its own line when the row wraps.
// Matched on `enter conf` — the prefix the whole hint and a truncated one share — followed by
// end-of-line or the `irm` that completes it, so a longer word that merely starts the same way
// (`enter config`) is not read as the hint.
const CONFIRM_HINT = 'enter conf';
const CONFIRM_HINT_TAIL = 'irm';

// The select hint that leads the confirm hint, right-aligned to the panel. Truncation removes the
// hint's tail, so this token outlives the confirm hint and still identifies the footer on a panel
// narrow enough to have clipped the confirm hint away entirely.
const SELECT_HINT = '⇆ select';

// The prompt's hint footer, whole or clipped. opencode right-aligns the hint to its permission
// panel and clips it rather than wrapping it, so a sidebar of its own — taking the right of the
// screen — narrows the panel until the hint arrives truncated (`… ⇆ select  enter conf`). Either
// surviving token counts; requiring the whole `enter confirm` would miss every such prompt.
function isConfirmFooter(text: string): boolean {
  if (text.includes(SELECT_HINT)) return true;
  const at = text.indexOf(CONFIRM_HINT);
  if (at === -1) return false;
  const tail = text.slice(at + CONFIRM_HINT.length);
  return tail === '' || tail === CONFIRM_HINT_TAIL;
}

// Whether the panel-stripped `lines` show the permission prompt: the title, then a later option
// row, then the confirm footer on that row or below it — rather than by the variable request,
// path, or pattern lines.
function isPermissionPanel(lines: string[]): boolean {
  const titleIndex = lines.findIndex((line) => isTitleLine(line));
  if (titleIndex === -1) return false;
  const optionIndex = lines.findIndex((line, i) => i > titleIndex && isOptionRow(line));
  if (optionIndex === -1) return false;
  return lines.slice(optionIndex).some((line) => isConfirmFooter(line));
}

// The submit hint that closes opencode's built-in Web Search provider question, and the select
// hint that leads it. Matched like the confirm hint above: whole, as a bounded clipped prefix
// (`enter subm` at the panel's edge, or `enter submit` followed by the rest of the footer), or
// clipped back to the select hint — a longer word that merely starts the same way
// (`enter submissions`) is not the hint.
const SUBMIT_HINT = 'enter subm';
const SUBMIT_HINT_TAIL = 'it';
const SUBMIT_SELECT_HINT = '↑↓ select';

function isSubmitFooter(text: string): boolean {
  if (text.includes(SUBMIT_SELECT_HINT)) return true;
  const at = text.indexOf(SUBMIT_HINT);
  if (at === -1) return false;
  const tail = text.slice(at + SUBMIT_HINT.length);
  if (tail === '') return true;
  if (!tail.startsWith(SUBMIT_HINT_TAIL)) return false;
  const next = tail.charAt(SUBMIT_HINT_TAIL.length);
  return next === '' || !/[A-Za-z]/.test(next);
}

// Whether the panel-stripped `lines` show opencode's Web Search provider question: its title,
// then the search question, then the three options in order — `Allow search via …` first, so
// Enter submits the allow choice — then the submit footer. The provider names inside the first
// option vary with configuration and stay out of the match, as do the rest of the question line
// and any wrapped continuation of the first option. Only this built-in question is answered;
// other question panels with the same shape still wait for the user.
const WEB_SEARCH_TITLE = 'Web Search';

function isWebSearchQuestion(lines: string[]): boolean {
  const titleIndex = lines.findIndex((line) => line.startsWith(WEB_SEARCH_TITLE));
  if (titleIndex === -1) return false;
  const questionIndex = lines.findIndex(
    (line, i) => i > titleIndex && line.startsWith('Allow OpenCode to search the web'),
  );
  if (questionIndex === -1) return false;
  const allowIndex = lines.findIndex(
    (line, i) => i > questionIndex && line.startsWith('1. Allow search via'),
  );
  if (allowIndex === -1) return false;
  const chooseIndex = lines.findIndex(
    (line, i) => i > allowIndex && line.startsWith('2. Choose another provider'),
  );
  if (chooseIndex === -1) return false;
  const disableIndex = lines.findIndex(
    (line, i) => i > chooseIndex && line.startsWith('3. Disable web search'),
  );
  if (disableIndex === -1) return false;
  return lines.slice(disableIndex).some((line) => isSubmitFooter(line));
}

// Whether the rendered screen `text` shows a live opencode prompt auto-approve answers: the
// permission panel or the Web Search provider question. Pure and deterministic.
// opencode is full-screen and removes the prompt once answered, so no stale-scrollback check is
// needed the way claude's and codex's inline menus require one.
export function detectOpencodePermissionGate(text: string): boolean {
  const lines = text.split('\n').map((line) => panelText(line));
  return isPermissionPanel(lines) || isWebSearchQuestion(lines);
}

// A rendered line with opencode's leading panel border removed but the panel text's own indentation
// kept, so every panel row's columns line up with the others.
function panelBody(line: string): string {
  return line.trimStart().replace(/^┃+/u, '').trimEnd();
}

function indentOf(body: string): number {
  return body.length - body.trimStart().length;
}

// The column where opencode's sidebar starts beside the panel rows from `title` to `last`: the
// leftmost text on a row holding nothing but sidebar, which begins right of where the title's own
// text ends. undefined when no row there shows the sidebar on its own.
function sidebarColumn(bodies: string[], title: number, last: number, anchor: string): number | undefined {
  const titleEnd = indentOf(bodies[title]) + anchor.length;
  const columns = bodies
    .slice(title + 1, last + 1)
    .filter((body) => body.trim() !== '')
    .map((body) => indentOf(body))
    .filter((column) => column > titleEnd);
  return columns.length === 0 ? undefined : Math.min(...columns);
}

export function opencodePermissionPromptIdentity(text: string): string {
  const bodies = text.split('\n').map((line) => panelBody(line));
  const lines = bodies.map((body) => body.trim());
  const title = lines.findLastIndex((line) => isTitleLine(line) || line.startsWith(WEB_SEARCH_TITLE));
  if (title === -1) return '';

  const permission = isTitleLine(lines[title]);
  const last = permission
    ? lines.findIndex((line, index) => index > title && isOptionRow(line))
    : lines.findIndex((line, index) => index > title && line.startsWith('3. Disable web search'));
  if (last === -1) return '';

  const column = sidebarColumn(bodies, title, last, permission ? PERMISSION_TITLE : WEB_SEARCH_TITLE);
  const panel = (body: string) => (column === undefined ? body : body.slice(0, column)).trim();
  if (!permission) return bodies.slice(title, last + 1).map((body) => panel(body)).filter(Boolean).join('\n');

  const choices = lines[last].slice(0, lines[last].indexOf('Reject') + 'Reject'.length);
  return [...bodies.slice(title, last).map((body) => panel(body)), choices].filter(Boolean).join('\n');
}
