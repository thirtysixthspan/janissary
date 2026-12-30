const IMPORT_CALL = /(?<![\w$-])(?:import|require)\($/;
const IMPORT_STATEMENT = /(?:^|[\n`;])[ \t]*(?:(?:import|export)\b[\w$*{},\s]*\bfrom|import)$/;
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

export function isCheckedCodePath(text: string, offset: number, prefix: string): boolean {
  const joinedAssignment = prefix.includes('=');
  const quote = text[offset - 1];
  if (quote !== '"' && quote !== "'") {
    return !joinedAssignment;
  }
  const before = text.slice(0, offset - 1);
  const line = before.slice(Math.max(before.lastIndexOf('\n'), before.lastIndexOf('`')) + 1);
  const flagEnd = evaluationEnd(line);
  if (flagEnd !== undefined && !joinedAssignment) {
    return true;
  }
  const code = before.trimEnd();
  const isImport = IMPORT_CALL.test(code) || IMPORT_STATEMENT.test(code);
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
