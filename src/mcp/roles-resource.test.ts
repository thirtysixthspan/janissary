import { describe, expect, it } from 'vitest';
import { findRoleText, parseRolesListing, roleListEntries } from './roles-resource.js';

const LISTING_TEXT = `{
  "roles": [
    {
      "description": "Plans the work",
      "name": "planning",
      "models": [],
      "commands": ["roles list"]
    },
    {
      "name": "code review",
      "description": "Reviews the code",
      "models": [],
      "commands": []
    },
    {
      "name": "__proto__",
      "description": "Prototype named role",
      "models": [],
      "commands": []
    },
    {
      "name": "quiet",
      "description": "",
      "models": [],
      "commands": []
    }
  ]
}`;

describe('roles listing core', () => {
  it('parses a listing keeping role objects and order', () => {
    const roles = parseRolesListing(LISTING_TEXT);

    expect(roles.map((role) => role.name)).toEqual(['planning', 'code review', '__proto__', 'quiet']);
    expect(JSON.stringify(roles[0])).toBe(
      '{"description":"Plans the work","name":"planning","models":[],"commands":["roles list"]}',
    );
  });

  it('throws Roles listing is malformed for text outside the listing shape', () => {
    const malformedTexts = [
      'not json',
      '[]',
      '{}',
      '{"roles":{}}',
      '{"roles":[{"description":"x"}]}',
      '{"roles":[{"name":"x","description":42}]}',
    ];

    for (const text of malformedTexts) {
      expect(() => parseRolesListing(text)).toThrow(new Error('Roles listing is malformed.'));
    }
  });

  it('builds list entries with encoded URIs, stored names and descriptions, omitting an empty description', () => {
    const roles = parseRolesListing(LISTING_TEXT);

    const entries = roleListEntries(roles);

    expect(entries).toEqual([
      { uri: 'roles://catalog/planning', name: 'planning', description: 'Plans the work' },
      { uri: 'roles://catalog/code%20review', name: 'code review', description: 'Reviews the code' },
      { uri: 'roles://catalog/__proto__', name: '__proto__', description: 'Prototype named role' },
      { uri: 'roles://catalog/quiet', name: 'quiet' },
    ]);
    expect(entries[3]).not.toHaveProperty('description');
  });

  it('finds a role by trimmed, case-insensitive, decoded segment', () => {
    const roles = parseRolesListing(LISTING_TEXT);
    const planningText = `{
  "roles": [
    {
      "description": "Plans the work",
      "name": "planning",
      "models": [],
      "commands": [
        "roles list"
      ]
    }
  ]
}`;

    expect(findRoleText(roles, 'PLANNING')).toBe(planningText);
    expect(findRoleText(roles, '%20planning')).toBe(planningText);
    expect(JSON.parse(findRoleText(roles, 'code%20review') ?? '')).toEqual({
      roles: [{ name: 'code review', description: 'Reviews the code', models: [], commands: [] }],
    });
    expect(JSON.parse(findRoleText(roles, '__proto__') ?? '')).toEqual({
      roles: [{ name: '__proto__', description: 'Prototype named role', models: [], commands: [] }],
    });
  });

  it('returns undefined for an unknown, absent built-in or undecodable role', () => {
    const roles = parseRolesListing(LISTING_TEXT);

    expect(findRoleText(roles, 'reviewer')).toBeUndefined();
    expect(findRoleText(roles, 'research')).toBeUndefined();
    expect(findRoleText(roles, '%ZZ')).toBeUndefined();
  });
});
