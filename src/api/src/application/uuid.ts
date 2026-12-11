const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** An id the database can look up; anything else is treated as not found (D-26). */
export const isUuid = (value: string): boolean => UUID.test(value);
