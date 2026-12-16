/**
 * Stand-in photographs of the courts (spec 22 §5): illustrations, not photographs of these courts,
 * so they carry no alternative text. Courts take them in catalog order, so a court keeps the same
 * photograph on SCR-03 and SCR-05.
 */
const PHOTOS = ['court-hall-blue', 'court-four-players', 'shuttle-net'] as const;

export const photoOf = (index: number): string => PHOTOS[index % PHOTOS.length] ?? PHOTOS[0];
