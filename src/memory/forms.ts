export interface AgentMemoryForm {
  name: string;
  syntax: string;
  example: string;
}

export interface PeopleMemoryForm {
  name: string;
  syntax: string;
}

export const AGENT_MEMORY_FORMS: readonly AgentMemoryForm[] = [
  {
    name: 'record',
    syntax: 'memory record <memory-id> [--title <title>] [--ref <ref>]... [--] "<content>"',
    example: 'memory record <memory-id> --title "Build tool" --ref src/build.ts "The build uses esbuild."',
  },
  {
    name: 'search',
    syntax: 'memory search <memory-id> [--limit <n>] [--] "<query>"',
    example: 'memory search <memory-id> --limit 5 "build tool"',
  },
  {
    name: 'export',
    syntax: 'memory export <memory-id> [[--] "<query>"]',
    example: 'memory export <memory-id> "build-memory"',
  },
  { name: 'get', syntax: 'memory get <memory-id> <n>', example: 'memory get <memory-id> 3' },
  {
    name: 'update',
    syntax: 'memory update <memory-id> <n> [--title <title>] [--content <text>] [--ref <ref>]... [--no-refs]',
    example: 'memory update <memory-id> 3 --content "The build uses Vite." --no-refs',
  },
  { name: 'remove', syntax: 'memory remove <memory-id> <n>', example: 'memory remove <memory-id> 3' },
  { name: 'list', syntax: 'memory list', example: 'memory list' },
];

export const PEOPLE_MEMORY_FORMS: readonly PeopleMemoryForm[] = [
  { name: 'open', syntax: 'memory open <memory-id>' },
];

const USAGE_LEAD = 'Usage: ';
const USAGE_INDENT = ' '.repeat(USAGE_LEAD.length);

export function memoryUsage(forms: readonly { syntax: string }[]): string {
  return forms.map((form, index) => `${index === 0 ? USAGE_LEAD : USAGE_INDENT}${form.syntax}`).join('\n');
}
