"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireTrainer } from "@/lib/auth";
import {
  parsePrescription,
  exerciseRowsFrom,
  parseAssignedSlot,
} from "@/lib/workout-form";
import { formatDate, parseDateInput, toDateInput } from "@/lib/format";
import { workoutDay } from "@/lib/library-view";
import {
  scheduleEnd,
  toScheduleWeeks,
  weekdayDates,
} from "@/lib/week-schedule";
import {
  recordExerciseNamesSafely,
  saveExerciseMediaSafely,
} from "@/lib/exercise-catalog";
import {
  assigneePhrase,
  resolveAssignees,
  revalidateAssignedWorkouts,
} from "@/lib/assignees";
import type { AssignState } from "@/components/AssignClients";

export type TemplateFormState = { error?: string };

export async function createTemplate(
  _prev: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  const trainer = await requireTrainer();

  const { data, error } = parsePrescription(formData);
  if (error || !data) return { error: error ?? "Something went wrong." };

  const template = await prisma.workoutTemplate.create({
    data: {
      title: data.title,
      notes: data.notes,
      discipline: data.discipline,
      trainerId: trainer.id,
      exercises: { create: data.exercises },
    },
  });

  await recordExerciseNamesSafely(trainer.id, data.exercises.map((e) => e.name));
  // After the names, so every movement in the session already has a catalog
  // row for the demo to attach to.
  await saveExerciseMediaSafely(trainer.id, data.media);
  // The list that manages demos is a different page and would otherwise
  // keep showing the movement as having none.
  if (data.media.length) revalidatePath("/exercises");

  revalidatePath("/library");
  redirect(`/library/${template.id}`);
}

export async function updateTemplate(
  templateId: string,
  _prev: TemplateFormState,
  formData: FormData,
): Promise<TemplateFormState> {
  const trainer = await requireTrainer();

  const template = await prisma.workoutTemplate.findFirst({
    where: { id: templateId, trainerId: trainer.id },
  });
  if (!template) return { error: "Workout not found." };

  const { data, error } = parsePrescription(formData);
  if (error || !data) return { error: error ?? "Something went wrong." };

  // Editing replaces the prescription, mirroring updateWorkout.
  await prisma.$transaction([
    prisma.templateExercise.deleteMany({ where: { templateId } }),
    prisma.workoutTemplate.update({
      where: { id: templateId },
      data: {
        title: data.title,
        notes: data.notes,
        discipline: data.discipline,
        exercises: { create: data.exercises },
      },
    }),
  ]);

  // Outside the transaction on purpose: the catalog is a convenience index, and
  // it must never be able to roll back a saved session.
  await recordExerciseNamesSafely(trainer.id, data.exercises.map((e) => e.name));
  // After the names, so every movement in the session already has a catalog
  // row for the demo to attach to.
  await saveExerciseMediaSafely(trainer.id, data.media);
  // The list that manages demos is a different page and would otherwise
  // keep showing the movement as having none.
  if (data.media.length) revalidatePath("/exercises");

  revalidatePath("/library");
  revalidatePath(`/library/${templateId}`);
  redirect(`/library/${templateId}`);
}

export async function deleteTemplate(templateId: string) {
  const trainer = await requireTrainer();

  const template = await prisma.workoutTemplate.findFirst({
    where: { id: templateId, trainerId: trainer.id },
  });
  if (!template) redirect("/library");

  // Program slots referencing this template cascade away with it.
  await prisma.workoutTemplate.delete({ where: { id: template.id } });

  revalidatePath("/library");
  revalidatePath("/programs");
  redirect("/library");
}

// Bulk: assign one saved workout to several people on a date. Each becomes an
// independent, editable Workout (a snapshot) — later template edits don't touch
// already-assigned sessions.
//
// "People" rather than "clients" since the coach can be one of them; a session
// assigned to the coach is the identical row with clientId === trainerId. See
// src/lib/assignees.ts.
export async function assignTemplate(
  templateId: string,
  _prev: AssignState,
  formData: FormData,
): Promise<AssignState> {
  const trainer = await requireTrainer();

  const template = await prisma.workoutTemplate.findFirst({
    where: { id: templateId, trainerId: trainer.id },
    include: { exercises: { orderBy: { order: "asc" } } },
  });
  if (!template) return { error: "Workout not found." };

  const { targets, error } = await resolveAssignees(trainer, formData);
  if (error || !targets) return { error: error ?? "Something went wrong." };

  const scheduledDate = parseDateInput(formData.get("date"));
  if (!scheduledDate) return { error: "Pick a valid date." };

  const rows = exerciseRowsFrom(template.exercises);
  const slot = parseAssignedSlot(formData);

  await prisma.$transaction(
    targets.map((t) =>
      prisma.workout.create({
        data: {
          title: template.title,
          notes: template.notes,
          // Travels with the snapshot: a climbing template must not
          // materialise into strength sessions.
          discipline: template.discipline,
          scheduledDate,
          // The same time, length and attendance for everyone in the batch.
          // Assigning one session to six people at 6am is a group session, and
          // that is exactly the case this form exists for; anyone needing six
          // different times is scheduling six sessions, not one.
          ...slot,
          status: "ASSIGNED",
          clientId: t.id,
          trainerId: trainer.id,
          exercises: { create: rows },
        },
      }),
    ),
  );

  revalidateAssignedWorkouts(trainer.id, targets);

  return {
    ok: `Assigned “${template.title}” to ${assigneePhrase(targets, trainer.id)}.`,
  };
}

// Enough to cover a full 12-week run of a busy week for a few people at once,
// and a ceiling on one request's transaction. Past it the form says to split
// the run rather than leaving a coach waiting on a write that may time out.
const MAX_SCHEDULED_SESSIONS = 500;

// Put the library's week on the calendar: every ticked workout whose title
// starts with a day lands on that weekday, once a week, for the weeks picked.
// See src/lib/week-schedule.ts for how the dates fall.
//
// The weekday is read from the title here, on the server, never posted by the
// form. A workout renamed to another day while the page was open goes where
// its title now says, and one whose day was taken off is left out.
export async function scheduleLibraryWeek(
  _prev: AssignState,
  formData: FormData,
): Promise<AssignState> {
  const trainer = await requireTrainer();

  const ids = formData.getAll("templateId").map(String).filter(Boolean);
  if (ids.length === 0) return { error: "Tick at least one workout." };

  const { targets, error } = await resolveAssignees(trainer, formData);
  if (error || !targets) return { error: error ?? "Something went wrong." };

  const start = parseDateInput(formData.get("date"));
  if (!start) return { error: "Pick a valid start date." };

  const weeks = toScheduleWeeks(formData.get("weeks"));
  if (weeks == null) return { error: "Pick how many weeks to schedule." };

  const templates = await prisma.workoutTemplate.findMany({
    where: { id: { in: ids }, trainerId: trainer.id },
    include: { exercises: { orderBy: { order: "asc" } } },
  });
  const week = templates.flatMap((template) => {
    const day = workoutDay(template.title);
    return day == null ? [] : [{ template, day }];
  });
  if (week.length === 0) {
    return { error: "None of those workouts has a day in its title any more." };
  }

  const plan = week
    .flatMap(({ template, day }) =>
      weekdayDates(start, day, weeks).map((date) => ({ template, date })),
    )
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  // Running this again over weeks it already filled must not put every
  // session on the calendar twice. A session counts as already there when the
  // same person has one with the same title on the same day, logged or not;
  // whatever else is on that day is left alone.
  const existing = await prisma.workout.findMany({
    where: {
      trainerId: trainer.id,
      clientId: { in: targets.map((t) => t.id) },
      scheduledDate: { gte: start, lt: scheduleEnd(start, weeks) },
    },
    select: { clientId: true, title: true, scheduledDate: true },
  });
  const key = (clientId: string, title: string, date: Date) =>
    `${clientId}\n${toDateInput(date)}\n${title}`;
  const already = new Set(
    existing.map((w) => key(w.clientId, w.title, w.scheduledDate)),
  );

  const slot = parseAssignedSlot(formData);
  const writes = targets.flatMap((t) =>
    plan
      .filter(({ template, date }) => !already.has(key(t.id, template.title, date)))
      .map(({ template, date }) => ({ clientId: t.id, template, date })),
  );
  const skipped = targets.length * plan.length - writes.length;
  const skippedNote =
    skipped === 0
      ? ""
      : ` ${skipped} ${skipped === 1 ? "was" : "were"} already on the calendar and left as ${skipped === 1 ? "it was" : "they were"}.`;

  if (writes.length === 0) {
    return {
      ok: `Nothing new to add: all ${skipped} of those sessions are already on the calendar.`,
    };
  }
  if (writes.length > MAX_SCHEDULED_SESSIONS) {
    return {
      error: `That's ${writes.length} sessions in one go. Schedule fewer weeks or fewer people at a time (${MAX_SCHEDULED_SESSIONS} at most).`,
    };
  }

  await prisma.$transaction(
    writes.map(({ clientId, template, date }) =>
      prisma.workout.create({
        data: {
          title: template.title,
          notes: template.notes,
          discipline: template.discipline,
          scheduledDate: date,
          // One time, length and attendance for the whole run, as with a
          // program: see assignProgram in (trainer)/programs/actions.ts.
          ...slot,
          status: "ASSIGNED",
          clientId,
          trainerId: trainer.id,
          exercises: { create: exerciseRowsFrom(template.exercises) },
        },
      }),
    ),
  );

  revalidateAssignedWorkouts(trainer.id, targets);

  const first = writes.reduce((a, w) => (w.date < a ? w.date : a), writes[0].date);
  const last = writes.reduce((a, w) => (w.date > a ? w.date : a), writes[0].date);
  return {
    ok: `Scheduled ${writes.length} session${writes.length === 1 ? "" : "s"} for ${assigneePhrase(
      targets,
      trainer.id,
    )}, ${formatDate(first)} to ${formatDate(last)}.${skippedNote}`,
  };
}

// The client-detail direction: client is fixed, trainer picks a saved workout.
export async function assignTemplateToClient(
  clientId: string,
  _prev: AssignState,
  formData: FormData,
): Promise<AssignState> {
  const trainer = await requireTrainer();

  const client = await prisma.user.findFirst({
    where: { id: clientId, trainerId: trainer.id, role: "CLIENT" },
    select: { id: true, name: true },
  });
  if (!client) return { error: "Client not found." };

  const templateId = String(formData.get("templateId") ?? "");
  const template = await prisma.workoutTemplate.findFirst({
    where: { id: templateId, trainerId: trainer.id },
    include: { exercises: { orderBy: { order: "asc" } } },
  });
  if (!template) return { error: "Pick a saved workout." };

  const scheduledDate = parseDateInput(formData.get("date"));
  if (!scheduledDate) return { error: "Pick a valid date." };

  await prisma.workout.create({
    data: {
      title: template.title,
      notes: template.notes,
      discipline: template.discipline,
      scheduledDate,
      ...parseAssignedSlot(formData),
      status: "ASSIGNED",
      clientId: client.id,
      trainerId: trainer.id,
      exercises: { create: exerciseRowsFrom(template.exercises) },
    },
  });

  revalidatePath(`/clients/${client.id}`);
  revalidatePath("/dashboard");
  revalidatePath("/calendar");

  return { ok: `Assigned “${template.title}” to ${client.name}.` };
}
