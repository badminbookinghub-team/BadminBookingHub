/** Immutable half-open interval [start, end) (PA3 C2; BR-03, AC-03.4). */
export class TimeRange {
  readonly start: Date;
  readonly end: Date;

  constructor(start: Date, end: Date) {
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
      throw new RangeError('TimeRange requires end > start');
    }
    this.start = new Date(start.getTime());
    this.end = new Date(end.getTime());
  }

  static of(start: Date, minutes: number): TimeRange {
    return new TimeRange(start, new Date(start.getTime() + minutes * 60_000));
  }

  durationMinutes(): number {
    return (this.end.getTime() - this.start.getTime()) / 60_000;
  }

  overlaps(other: TimeRange): boolean {
    return this.start < other.end && other.start < this.end;
  }

  /**
   * True iff both endpoints are whole multiples of `minutes` (with zero seconds). The venue offset
   * (+07:00) is a whole number of hours, so UTC alignment equals local alignment for 30-minute grids.
   */
  isAlignedTo(minutes: number): boolean {
    const step = minutes * 60_000;
    return this.start.getTime() % step === 0 && this.end.getTime() % step === 0;
  }

  /** Consecutive blocks of `minutes` (BR-17); the last block may be shorter if not aligned. */
  split(minutes: number): TimeRange[] {
    const blocks: TimeRange[] = [];
    let cursor = this.start;
    while (cursor < this.end) {
      const next = new Date(Math.min(cursor.getTime() + minutes * 60_000, this.end.getTime()));
      blocks.push(new TimeRange(cursor, next));
      cursor = next;
    }
    return blocks;
  }

  equals(other: TimeRange): boolean {
    return (
      this.start.getTime() === other.start.getTime() && this.end.getTime() === other.end.getTime()
    );
  }
}
