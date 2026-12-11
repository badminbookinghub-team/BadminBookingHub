/** Source of the current instant; injectable so time-dependent rules are testable (PA3 §4.2, PA4 §2.5). */
export interface Clock {
  now(): Date;
}
