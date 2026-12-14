import Link from "next/link";
import { requireTrainer } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { Container, PageHeading, ButtonLink, EmptyState } from "@/components/ui";
import { assignableClients } from "@/lib/assignees";
import { ScheduleWeekForm, type ScheduleDay } from "@/components/ScheduleWeekForm";
import { arrangeLibrary, workoutDay } from "@/lib/library-view";
import { formatDateShort, toDateInput } from "@/lib/format";
import { scheduleLibraryWeek } from "../actions";

// The library's week, put on real dates. The library already files each
// workout under the day its title starts with ("Mon · Lift: …"), and the
// "By day" view and the side-by-side board both show that week, but nothing
// turned it into sessions: assigning asked for one date per workout, and a
// program allows one workout a day. This asks only when to start and for how
// many weeks. See src/lib/week-schedule.ts.
export default async function ScheduleWeekPage() {
  const trainer = await requireTrainer();

  const [templates, clients] = await Promise.all([
    prisma.workoutTemplate.findMany({
      where: { trainerId: trainer.id },
      include: { _count: { select: { exercises: true } } },
    }),
    assignableClients(trainer.id),
  ]);

  // Laid out as the library's "By day" view lays it out, so the week here is
  // the week the coach already sees there, in the same order.
  const groups = arrangeLibrary(
    templates.map((t) => ({
      id: t.id,
      title: t.title,
      discipline: t.discipline,
      exercises: t._count.exercises,
      updatedAt: t.updatedAt.getTime(),
      updatedLabel: formatDateShort(t.updatedAt),
    })),
    "day",
  );
  const week: ScheduleDay[] = groups.flatMap((g) => {
    const rows = g.rows.flatMap((r) => {
      const day = workoutDay(r.title);
      return day == null
        ? []
        : [{ id: r.id, title: r.title, day, exercises: r.exercises }];
    });
    return rows.length && g.label ? [{ label: g.label, rows }] : [];
  });
  const unscheduled = templates.filter((t) => workoutDay(t.title) == null);

  return (
    <Container className="max-w-3xl">
      <Link
        href="/library?view=day"
        className="metric -ml-2 inline-flex min-h-11 items-center rounded-[var(--radius-sm)] px-2 text-xs text-ink-soft transition-colors hover:text-ink sm:min-h-0 sm:py-1"
      >
        ‹ Workouts
      </Link>

      <div className="mt-3">
        <PageHeading eyebrow="Workout library" title="Schedule your week">
          Put the week your library already lays out onto the calendar: each
          workout on the day its title starts with, for as many weeks as you
          like. Two on one day is fine.
        </PageHeading>
      </div>

      <div className="mt-7">
        {week.length === 0 ? (
          <EmptyState
            title="No workout has a day yet"
            action={
              <ButtonLink href="/library" size="sm" variant="outline">
                Go to your workouts
              </ButtonLink>
            }
          >
            Start a workout&rsquo;s title with a day, like &ldquo;Mon · Lower
            Body&rdquo;, and it shows up here on that day.
          </EmptyState>
        ) : (
          <>
            <ScheduleWeekForm
              action={scheduleLibraryWeek}
              week={week}
              clients={clients}
              self={{ id: trainer.id }}
              defaultDate={toDateInput(new Date())}
            />
            {unscheduled.length > 0 ? (
              <p className="mt-6 text-xs text-ink-soft">
                Not in your week, because the title doesn&rsquo;t start with a
                day: {unscheduled.map((t) => t.title).join(", ")}.
              </p>
            ) : null}
          </>
        )}
      </div>
    </Container>
  );
}
