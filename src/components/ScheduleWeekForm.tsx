"use client";

import { useActionState, useState } from "react";
import { Card, Field, Input, Select, FormError, buttonClass } from "@/components/ui";
import {
  AssigneePicker,
  AttendancePicker,
  type AssignState,
} from "@/components/AssignClients";
import {
  SESSION_LENGTHS,
  DEFAULT_SESSION_LENGTH,
  sessionLengthLabel,
} from "@/lib/constants";
import { formatDate, parseDateInput } from "@/lib/format";
import {
  DEFAULT_SCHEDULE_WEEKS,
  SCHEDULE_WEEK_COUNTS,
  toScheduleWeeks,
  weekdayDates,
} from "@/lib/week-schedule";

export type ScheduleDay = {
  label: string;
  rows: { id: string; title: string; day: number; exercises: number }[];
};

type Tally = { sessions: number; first: Date | null; last: Date | null };

// What the form as it stands would write, worked out from the form itself so
// it can never disagree with what gets posted. Sessions already on the
// calendar are counted here and skipped by the action, whose success line
// says how many it left alone.
function tally(form: HTMLFormElement, days: Map<string, number>): Tally {
  const data = new FormData(form);
  const start = parseDateInput(data.get("date"));
  const weeks = toScheduleWeeks(data.get("weeks"));
  const people = data.getAll("clientId").length;
  if (!start || weeks == null || people === 0) {
    return { sessions: 0, first: null, last: null };
  }
  const dates = data
    .getAll("templateId")
    .flatMap((id) => {
      const day = days.get(String(id));
      return day == null ? [] : weekdayDates(start, day, weeks);
    })
    .sort((a, b) => a.getTime() - b.getTime());
  return {
    sessions: dates.length * people,
    first: dates[0] ?? null,
    last: dates.at(-1) ?? null,
  };
}

export function ScheduleWeekForm({
  action,
  week,
  clients,
  self,
  defaultDate,
}: {
  action: (state: AssignState, formData: FormData) => Promise<AssignState>;
  week: ScheduleDay[];
  clients: { id: string; name: string }[];
  self: { id: string };
  defaultDate: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const days = new Map(week.flatMap((d) => d.rows.map((r) => [r.id, r.day])));

  // The first render's tally, before there is a form to read: every workout
  // ticked, the coach alone, the default weeks from the default date. Those
  // are the inputs' defaults below, so the two start out equal.
  const [count, setCount] = useState<Tally>(() => {
    const start = parseDateInput(defaultDate);
    const dates = start
      ? week
          .flatMap((d) => d.rows)
          .flatMap((r) => weekdayDates(start, r.day, DEFAULT_SCHEDULE_WEEKS))
          .sort((a, b) => a.getTime() - b.getTime())
      : [];
    return { sessions: dates.length, first: dates[0] ?? null, last: dates.at(-1) ?? null };
  });

  const recount = (form: HTMLFormElement) => setCount(tally(form, days));

  return (
    <form
      action={formAction}
      onChange={(e) => recount(e.currentTarget)}
      // React resets the form after the action succeeds, which puts every box
      // back to its default. The reset event comes before the fields change,
      // so read them on the next frame.
      onReset={(e) => {
        const form = e.currentTarget;
        requestAnimationFrame(() => recount(form));
      }}
      className="flex flex-col gap-8"
    >
      <section>
        <h2 className="font-display text-lg font-semibold text-ink">Your week</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Each workout goes on the day its title starts with, every week. Untick
          any you&rsquo;d rather leave out.
        </p>
        <div className="mt-4 flex flex-col gap-5">
          {week.map((d) => (
            <div key={d.label}>
              <p className="eyebrow mb-1.5 text-ink-soft">{d.label}</p>
              <Card className="divide-y divide-line">
                {d.rows.map((r) => (
                  <label
                    key={r.id}
                    className="flex cursor-pointer items-center gap-3 px-4 py-3 transition-colors hover:bg-paper"
                  >
                    <input
                      type="checkbox"
                      name="templateId"
                      value={r.id}
                      defaultChecked
                      className="h-4 w-4 shrink-0 accent-jade"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">
                        {r.title}
                      </span>
                      <span className="metric mt-0.5 block text-xs text-ink-soft">
                        {r.exercises} exercise{r.exercises === 1 ? "" : "s"}
                      </span>
                    </span>
                  </label>
                ))}
              </Card>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-semibold text-ink">Who</h2>
        <AssigneePicker clients={clients} self={self} selfChecked />
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-lg font-semibold text-ink">When</h2>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Starting" htmlFor="schedule-date">
            <Input
              id="schedule-date"
              name="date"
              type="date"
              defaultValue={defaultDate}
              required
            />
          </Field>
          <Field label="For" htmlFor="schedule-weeks">
            <Select
              id="schedule-weeks"
              name="weeks"
              defaultValue={String(DEFAULT_SCHEDULE_WEEKS)}
            >
              {SCHEDULE_WEEK_COUNTS.map((n) => (
                <option key={n} value={n}>
                  {n} week{n === 1 ? "" : "s"}
                </option>
              ))}
            </Select>
          </Field>
          {/* One time for every session, left blank on purpose: a lift and a
              climb on the same day would both land on it. Blank puts each
              session on its day with no time, which is how the program and
              single-workout forms treat it too. */}
          <Field label="Time (optional)" htmlFor="schedule-time">
            <Input id="schedule-time" name="startTime" type="time" className="metric" />
          </Field>
          <Field label="Length" htmlFor="schedule-duration">
            <Select
              id="schedule-duration"
              name="duration"
              defaultValue={String(DEFAULT_SESSION_LENGTH)}
            >
              {SESSION_LENGTHS.map((m) => (
                <option key={m} value={m}>
                  {sessionLengthLabel(m)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <AttendancePicker />
      </section>

      {/* Down here by the button, not at the top: the week above is long, and
          a result printed where nobody is looking reads as nothing happening. */}
      <div className="flex flex-col gap-3 border-t border-line pt-5">
        <FormError>{state.error}</FormError>
        {state.ok ? (
          <p
            role="status"
            className="rounded-[var(--radius-sm)] border border-jade/25 bg-jade-wash px-3.5 py-2.5 text-sm text-jade-strong"
          >
            {state.ok}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="submit"
            disabled={pending || count.sessions === 0}
            className={buttonClass("primary")}
          >
            {pending ? "Scheduling…" : "Schedule"}
          </button>
          <p className="metric text-sm text-ink-soft">
            {count.sessions === 0 || !count.first || !count.last
              ? "Tick a workout and a person to schedule."
              : `${count.sessions} session${count.sessions === 1 ? "" : "s"}, ${formatDate(count.first)} to ${formatDate(count.last)}`}
          </p>
        </div>
      </div>
    </form>
  );
}
