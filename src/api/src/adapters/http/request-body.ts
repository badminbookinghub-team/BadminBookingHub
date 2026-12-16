/**
 * Defensive readers for JSON request bodies: a field of the wrong type counts as not given, so the
 * normal validation messages apply (NFR-09).
 */
export type Body = Readonly<Record<string, unknown>>;

export function bodyOf(value: unknown): Body {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Body)
    : {};
}

export function text(body: Body, key: string): string {
  const v = body[key];
  return typeof v === 'string' ? v : '';
}

export function flag(body: Body, key: string): boolean {
  return body[key] === true;
}
