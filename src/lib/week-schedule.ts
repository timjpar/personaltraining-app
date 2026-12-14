// Putting the library's week onto real dates.
//
// The library already says which weekday each workout belongs to: the day at
// the start of its title, which workoutDay in library-view.ts reads. So
// scheduling a week needs a start date and a number of weeks, never a date per
// workout, and two workouts on one day (a lift and a climb) are no problem.
//
// Pure date arithmetic with no Prisma, so the form's live summary and the
// action that writes the sessions count the same dates.

import { addDays } from "@/lib/format";
import { DAYS_PER_WEEK } from "@/lib/constants";

export const SCHEDULE_WEEK_COUNTS = [1, 2, 3, 4, 6, 8, 12] as const;
export const DEFAULT_SCHEDULE_WEEKS = 4;

// Null for anything that isn't one of the offered counts, so a forged or
// stale value is refused rather than quietly turned into a month.
export function toScheduleWeeks(value: unknown): number | null {
  const n = Number(value);
  return (SCHEDULE_WEEK_COUNTS as readonly number[]).includes(n) ? n : null;
}

/**
 * Every date a workout filed under `day` (0 Sunday … 6 Saturday) lands on: the
 * first such weekday on or after `start`, then once a week, `weeks` times.
 * Starting on a Wednesday puts Monday's workout on the Monday after, so each
 * weekday gets exactly `weeks` sessions inside [start, start + 7 × weeks).
 */
export function weekdayDates(start: Date, day: number, weeks: number): Date[] {
  const first = (day - start.getDay() + DAYS_PER_WEEK) % DAYS_PER_WEEK;
  return Array.from({ length: weeks }, (_, w) =>
    addDays(start, first + w * DAYS_PER_WEEK),
  );
}

/** The day after the last date weekdayDates can return: the range's end. */
export function scheduleEnd(start: Date, weeks: number): Date {
  return addDays(start, weeks * DAYS_PER_WEEK);
}
