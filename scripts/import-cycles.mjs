import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

function sourceFiles(root) {
  const files = new Set();
  for (const tree of ['src', 'web/src']) {
    const directory = path.join(root, tree);
    const entries = readdirSync(directory, { recursive: true });
    for (const file of entries) {
      if (!/\.tsx?$/.test(file) || /\.(?:test[.-]|d\.ts$|spec\.tsx?$)/.test(file)) continue;
      if (file.includes('test-fixture') || file.startsWith('test/')) continue;
      files.add(path.join(tree, file));
    }
  }
  return files;
}

function hasRuntimeBinding(statement) {
  const clause = ts.isImportDeclaration(statement) ? statement.importClause : statement;
  if (!clause) return true;
  if (clause.isTypeOnly) return false;
  const bindings = ts.isImportClause(clause) ? clause.namedBindings : clause.exportClause;
  if (!bindings || ts.isNamespaceImport(bindings) || ts.isNamespaceExport(bindings)) return true;
  return Boolean(clause.name) || bindings.elements.length === 0 || bindings.elements.some((item) => !item.isTypeOnly);
}

function dependencies(root, file, files) {
  const source = ts.createSourceFile(file, readFileSync(path.join(root, file), 'utf8'), ts.ScriptTarget.Latest);
  const edges = [];
  for (const statement of source.statements) {
    if (!ts.isImportDeclaration(statement) && !ts.isExportDeclaration(statement)) continue;
    const specifier = statement.moduleSpecifier;
    if (!specifier || !ts.isStringLiteral(specifier) || !/^\.{1,2}\//.test(specifier.text)) continue;
    if (!hasRuntimeBinding(statement)) continue;

    const target = path.join(path.dirname(file), specifier.text);
    const candidates = [
      target, target.replace(/\.js$/, '.ts'), target.replace(/\.jsx$/, '.tsx'),
      target + '.ts', target + '.tsx', path.join(target, 'index.ts'), path.join(target, 'index.tsx'),
    ];
    const resolved = candidates.find((candidate) => files.has(candidate));
    if (resolved) edges.push(resolved);
  }
  return edges;
}

function cyclicGroups(graph) {
  const indices = new Map();
  const low = new Map();
  const stack = [];
  const active = new Set();
  const groups = [];

  function visit(file) {
    const index = indices.size;
    indices.set(file, index);
    low.set(file, index);
    stack.push(file);
    active.add(file);
    for (const dependency of graph.get(file)) {
      if (!indices.has(dependency)) {
        visit(dependency);
        low.set(file, Math.min(low.get(file), low.get(dependency)));
      } else if (active.has(dependency)) {
        low.set(file, Math.min(low.get(file), indices.get(dependency)));
      }
    }
    if (low.get(file) !== index) return;
    const group = [];
    let member;
    do {
      member = stack.pop();
      active.delete(member);
      group.push(member);
    } while (member !== file);
    if (group.length > 1 || graph.get(file).includes(file)) {
      groups.push(group.toSorted((left, right) => left.localeCompare(right)));
    }
  }

  for (const file of graph.keys()) {
    if (!indices.has(file)) visit(file);
  }
  return groups.toSorted((left, right) => left[0].localeCompare(right[0]));
}

export function findImportCycles(root) {
  const files = sourceFiles(root);
  const graph = new Map();
  for (const file of files) graph.set(file, dependencies(root, file, files));
  return cyclicGroups(graph);
}
