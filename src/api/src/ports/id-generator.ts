/** Generates identifiers for new aggregates (PA3 §4.2); replaceable in tests. */
export interface IdGenerator {
  next(): string;
}
