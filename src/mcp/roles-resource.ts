import { decodeResourceSegment, encodeResourceSegment } from './catalog-resource.js';

export const ROLES_RESOURCE_URI = 'roles://catalog';

export const ROLE_RESOURCE_TEMPLATE = 'roles://catalog/{role}';

export type RolesSource = {
  read: (signal: AbortSignal) => Promise<string>;
  lastKnown?: () => string | undefined;
};

type ParsedRole = {
  name: string;
  description: string;
  [key: string]: unknown;
};

type RoleListEntry = {
  uri: string;
  name: string;
  description?: string;
};

const MALFORMED_MESSAGE = 'Roles listing is malformed.';

function malformed(): never {
  throw new Error(MALFORMED_MESSAGE);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isParsedRole(value: unknown): value is ParsedRole {
  if (!isRecord(value)) return false;
  return typeof value.name === 'string' && typeof value.description === 'string';
}

export function parseRolesListing(text: string): ParsedRole[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return malformed();
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.roles)) return malformed();
  const roles: ParsedRole[] = [];
  for (const role of parsed.roles) {
    if (!isParsedRole(role)) return malformed();
    roles.push(role);
  }
  return roles;
}

export function roleListEntries(roles: readonly ParsedRole[]): RoleListEntry[] {
  return roles.map((role) => ({
    uri: `${ROLES_RESOURCE_URI}/${encodeResourceSegment(role.name)}`,
    name: role.name,
    ...(role.description !== '' && { description: role.description }),
  }));
}

export function findRoleText(roles: readonly ParsedRole[], segment: string): string | undefined {
  const decoded = decodeResourceSegment(segment);
  if (decoded === undefined) return undefined;
  const wanted = decoded.trim().toLowerCase();
  const role = roles.find((candidate) => candidate.name.trim().toLowerCase() === wanted);
  if (role === undefined) return undefined;
  return JSON.stringify({ roles: [role] }, null, 2);
}
