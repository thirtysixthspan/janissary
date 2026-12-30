const IMPORT_CALL = /(?<![\w$-])(?:import|require)\($/;
const IMPORT_START = /(?:^|[\n`;])[ \t]*(?:import|export)\b/;
const IMPORT_NAMES = /[\w$*{},\s]/;
const NODE_OR_FLAG = /\bnode\b|(\s(?:-[ep]+(?=\s)|--(?:eval|print)(?:=|(?=\s))))|[\r\u2028\u2029]/g;

function evaluationEnd(line: string): number | undefined {
  let sawNode = false;
  let end: number | undefined;
  for (const match of line.matchAll(NODE_OR_FLAG)) {
    if (match[1] === undefined) {
      sawNode = match[0] === 'node';
    } else if (sawNode) {
      end = match.index + match[0].length;
    }
  }
  return end;
}

function isImportStatement(text: string, end: number): boolean {
  if (text.endsWith('import', end)) {
    let start = end - 'import'.length;
    while (text[start - 1] === ' ' || text[start - 1] === '\t') {
      start -= 1;
    }
    return start === 0 || '\n`;'.includes(text[start - 1]);
  }
  if (!text.endsWith('from', end) || /\w/.test(text[end - 5] ?? '')) {
    return false;
  }
  let start = end - 'from'.length;
  while (start > 0 && IMPORT_NAMES.test(text[start - 1])) {
    start -= 1;
  }
  return IMPORT_START.test(text.slice(Math.max(0, start - 1), end));
}

function isModuleImport(text: string, end: number): boolean {
  while (end > 0 && /\s/.test(text[end - 1])) {
    end -= 1;
  }
  const call = text.slice(Math.max(0, end - 'require('.length - 1), end);
  return IMPORT_CALL.test(call) || isImportStatement(text, end);
}

export function isCheckedCodePath(text: string, offset: number, prefix: string): boolean {
  const joinedAssignment = prefix.includes('=');
  const quote = text[offset - 1];
  if (quote !== '"' && quote !== "'") {
    return !joinedAssignment;
  }
  const beforeQuote = offset - 1;
  const linePrefix = text.slice(text.lastIndexOf('\n', beforeQuote) + 1, beforeQuote);
  const line = linePrefix.slice(linePrefix.lastIndexOf('`') + 1);
  const flagEnd = evaluationEnd(line);
  if (flagEnd !== undefined && !joinedAssignment) {
    return true;
  }
  const isImport = isModuleImport(text, beforeQuote);
  if (!joinedAssignment) {
    return !isImport;
  }
  if (!isImport || flagEnd === undefined) {
    return false;
  }
  const afterFlag = line.slice(flagEnd).trimStart();
  const argument = prefix.replace(/^--(?:eval|print)=/, '');
  return argument.startsWith('"') && afterFlag === argument.slice(0, -1);
}
