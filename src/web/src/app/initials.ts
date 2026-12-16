/** Two initials for the avatar chip (Penpot header and landing account chip, spec 22 §4). */
export const initials = (name: string | null): string =>
  (name ?? '')
    .trim()
    .split(/\s+/)
    .filter((w) => w !== '')
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');
