// The one place that decides who may read what. Every query takes these as part of its WHERE,
// so what a viewer may not read behaves exactly like what does not exist.
import type { Prisma, Role } from "@/generated/prisma/client";

export type Viewer = { id: string; role: Role };

/** Trainees read only themselves, mentors their assigned trainees, the admin every trainee. */
export function readableTrainees({ id, role }: Viewer): Prisma.PersonWhereInput {
  const trainee = { role: "trainee" } as const;
  if (role === "trainee") return { ...trainee, id };
  if (role === "mentor") return { ...trainee, mentors: { some: { mentorId: id } } };
  return trainee;
}

/** Whose names a trainee may read, to know who sees their pages: their own mentors and the admins. */
export function readableStaff({ id, role }: Viewer): Prisma.PersonWhereInput {
  if (role !== "trainee") return { id: { in: [] } };
  return { OR: [{ role: "mentor", trainees: { some: { traineeId: id } } }, { role: "admin" }] };
}

/** The paths of those trainees. A private track is for its own trainee only. */
export function readablePaths(viewer: Viewer): Prisma.LearningPathWhereInput {
  return {
    trainee: readableTrainees(viewer),
    ...(viewer.role === "trainee" ? {} : { state: { not: "private" } }),
  };
}

const noSteps: Prisma.StepWhereInput = { id: { in: [] } };
/** Only an official path's steps are worked on and reviewed. */
const officialSteps = (viewer: Viewer): Prisma.StepWhereInput => ({
  bigStep: { path: { AND: [readablePaths(viewer), { state: "official" }] } },
});

/** The steps a viewer may start, send or finish: a trainee's own. */
export function workableSteps(viewer: Viewer) {
  return viewer.role === "trainee" ? officialSteps(viewer) : noSteps;
}

/** The steps a viewer may approve or return: those of a mentor's assigned trainees. */
export function reviewableSteps(viewer: Viewer) {
  return viewer.role === "mentor" ? officialSteps(viewer) : noSteps;
}
