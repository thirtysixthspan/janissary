const IMPORT_CALL = /(?<![\w$-])(?:import|require)\($/;
const IMPORT_STATEMENT = /(?:^|[\n`;])[ \t]*(?:(?:import|export)\b[\w$*{},\s]*\bfrom|import)$/;
const NODE_EVAL = /\bnode\b.*\s(?:-[ep]+|--eval|--print)\s/;

export function isModuleImport(text: string, offset: number): boolean {
  const quote = text[offset - 1];
  if (quote !== '"' && quote !== "'") {
    return false;
  }
  const before = text.slice(0, offset - 1);
  if (NODE_EVAL.test(before.slice(before.lastIndexOf('\n') + 1))) {
    return false;
  }
  const code = before.trimEnd();
  return IMPORT_CALL.test(code) || IMPORT_STATEMENT.test(code);
}
