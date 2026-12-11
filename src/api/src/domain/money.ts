/** Whole-VND amount, never negative (BR-36: VND without decimals). */
export class Money {
  static readonly ZERO = new Money(0);

  private constructor(readonly vnd: number) {}

  static of(vnd: number): Money {
    if (!Number.isSafeInteger(vnd) || vnd < 0) {
      throw new RangeError(`Money must be a whole, non-negative VND amount: ${String(vnd)}`);
    }
    return new Money(vnd);
  }

  plus(other: Money): Money {
    return Money.of(this.vnd + other.vnd);
  }

  equals(other: Money): boolean {
    return this.vnd === other.vnd;
  }
}
