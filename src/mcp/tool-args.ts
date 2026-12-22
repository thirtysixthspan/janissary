export function hasAnyField(args: Record<string, unknown>, fields: readonly string[]): boolean {
  return fields.some((field) => Object.hasOwn(args, field));
}

export function givenString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}
