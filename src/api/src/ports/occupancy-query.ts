/** A time range during which a court is occupied; carries no booking or customer data (NFR-15). */
export interface Occupancy {
  readonly courtId: string;
  readonly start: Date;
  readonly end: Date;
}

/** Read side of BR-03: bookings in Pending payment, Booked or Checked-in status. */
export interface OccupancyQuery {
  /** Occupancies overlapping [from, to). */
  between(from: Date, to: Date): Promise<Occupancy[]>;
}
