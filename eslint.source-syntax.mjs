import { reexportSelectors } from './eslint.test-lint.mjs';

const inlineErrorText = {
  selector: 'ConditionalExpression'
    + '[test.type="BinaryExpression"][test.operator="instanceof"][test.right.name="Error"]'
    + '[consequent.type="MemberExpression"][consequent.computed=false][consequent.property.name="message"]'
    + '[alternate.type="CallExpression"][alternate.callee.name="String"][alternate.arguments.length=1]',
  message: 'Use errorText from src/error-text.ts (or @shared/error-text in the web client).',
};

const errorTextExemptions = ['src/error-text.ts', '**/*.test.ts', '**/*.test.tsx', '**/*.test-d.ts', '**/*.test.fixture.ts'];
const reexportExemptions = ['src/protocol.ts', 'src/plugins/api/index.ts', 'src/plugins/fixture-v1/activate.ts'];

export const sourceSyntax = [
  // Direct imports only (`ai/guidelines/imports-and-barrel-files.md`): a server module never
  // re-exports another module's symbols. The exemptions are the deliberate public entry points —
  // the wire contract the client reaches through `@shared/protocol`, the published plugin contract,
  // and the frozen v1 compatibility fixture.
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: reexportExemptions,
    rules: {
      'no-restricted-syntax': ['error', ...reexportSelectors],
    },
  },
  {
    files: ['src/**/*.ts', 'src/**/*.tsx', 'web/src/**/*.ts', 'web/src/**/*.tsx'],
    ignores: errorTextExemptions,
    rules: {
      'no-restricted-syntax': ['error', inlineErrorText],
    },
  },
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: [...reexportExemptions, ...errorTextExemptions],
    rules: {
      'no-restricted-syntax': ['error', ...reexportSelectors, inlineErrorText],
    },
  },
];
