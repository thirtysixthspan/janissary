export function positionAt(text: string, index: number): { line: number; column: number } {
  const lineStart = text.lastIndexOf('\n', index - 1) + 1;
  return { line: text.slice(0, lineStart).split('\n').length, column: index - lineStart + 1 };
}
