import { cache } from "react";
import { companyTimeZone } from "@/config/time-zone";
import type { Prisma } from "@/generated/prisma/client";
import type { Locale } from "@/i18n/routing";
import { readablePaths, readableStaff, readableTrainees, type Viewer } from "@/lib/access";
import { getDb } from "@/lib/db";
import {
  getBigStepDates,
  countWaiting,
  getBigStepStatus,
  getCurrentStep,
  getProgress,
  getSkillGaps,
  isOverdue,
} from "./progress";
import type {
  DateString,
  Feedback,
  PathKindAndState,
  PathStep,
  PathView,
  SkillLevel,
  SkillRating,
  TraineeDashboard,
  TraineeSummary,
  Viewers,
} from "./types";

/** The company's calendar day of a moment. */
function toDay(moment: Date): DateString {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: companyTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(moment);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** A DATE column arrives as midnight UTC, so it must not be moved to another time zone. */
const fromDateColumn = (date: Date | null): DateString | undefined =>
  date?.toISOString().slice(0, 10);

/** The text in the page's language, or else (also when blank) in the other one. */
export const pick = (locale: Locale, en: string | null, ar: string | null) => {
  const [own, other] = locale === "ar" ? [ar, en] : [en, ar];
  return (own?.trim() ? own : other) ?? "";
};

const names = { nameEn: true, nameAr: true } as const;
/** By Arabic name, then English: the same order in both languages. */
const byName = [{ nameAr: "asc" }, { nameEn: "asc" }, { id: "asc" }] satisfies Prisma.PersonOrderByWithRelationInput[];
const inOrder = [{ position: "asc" }, { id: "asc" }] as const;
const newestFirst = [{ createdAt: "desc" }, { id: "desc" }] satisfies Prisma.StepReviewOrderByWithRelationInput[];

const pathSelect = {
  id: true,
  kind: true,
  state: true,
  titleEn: true,
  titleAr: true,
  goalEn: true,
  goalAr: true,
  startDate: true,
  bigSteps: {
    orderBy: [...inOrder],
    select: {
      id: true,
      titleEn: true,
      titleAr: true,
      steps: {
        orderBy: [...inOrder],
        select: {
          id: true,
          titleEn: true,
          titleAr: true,
          descriptionEn: true,
          descriptionAr: true,
          dueDate: true,
          status: true,
          link: true,
          notes: true,
          hint: true,
          hintAuthor: { select: names },
          skill: { select: { id: true, ...names } },
          needsApproval: true,
          completedAt: true,
          submissions: {
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 1,
            select: {
              id: true,
              note: true,
              link: true,
              createdAt: true,
              review: {
                select: {
                  decision: true,
                  comment: true,
                  createdAt: true,
                  reviewer: { select: names },
                },
              },
            },
          },
          reviews: {
            orderBy: newestFirst,
            take: 1,
            select: { decision: true, comment: true, createdAt: true },
          },
        },
      },
    },
  },
} satisfies Prisma.LearningPathSelect;

type PathRow = Prisma.LearningPathGetPayload<{ select: typeof pathSelect }>;
type StepRow = PathRow["bigSteps"][number]["steps"][number];

/** The trainee, if the viewer may read them, with those of their readable paths that match. */
function loadTrainee(viewer: Viewer, traineeId: string, where: Prisma.LearningPathWhereInput) {
  return getDb().person.findFirst({
    where: { AND: [readableTrainees(viewer), { id: traineeId }] },
    select: {
      ...names,
      paths: {
        where: { AND: [readablePaths(viewer), where] },
        orderBy: { id: "asc" },
        select: pathSelect,
      },
    },
  });
}

/** The newest review of a step that was sent back and not yet resubmitted. */
function returnedReview({ status, reviews: [review] }: StepRow) {
  return status === "in_progress" && review?.decision === "returned" ? review : undefined;
}

function toPathView(row: PathRow, locale: Locale, today: DateString): PathView {
  // The database only allows the states that each kind of path can have.
  const kindAndState = { kind: row.kind, state: row.state } as PathKindAndState;
  const currentStep = getCurrentStep(row.bigSteps.flatMap((bigStep) => bigStep.steps));
  const toStepView = (step: StepRow): PathStep => {
    const dueDate = fromDateColumn(step.dueDate);
    const review = returnedReview(step);
    const official = kindAndState.state === "official";
    const submission = official ? step.submissions[0] : undefined;
    const approval = submission?.review?.decision === "approved" ? submission.review : undefined;
    return {
      id: step.id,
      title: pick(locale, step.titleEn, step.titleAr),
      description: pick(locale, step.descriptionEn, step.descriptionAr) || undefined,
      dueDate,
      status: step.status,
      link: step.link ?? undefined,
      notes: step.notes ?? undefined,
      skill: step.skill ? pick(locale, step.skill.nameEn, step.skill.nameAr) : undefined,
      returned: review && { comment: review.comment!, date: toDay(review.createdAt) },
      needsApproval: official ? step.needsApproval : undefined,
      submission: submission && {
        id: submission.id,
        note: submission.note ?? undefined,
        link: submission.link ?? undefined,
        date: toDay(submission.createdAt),
      },
      approval: approval && {
        comment: approval.comment?.trim() ? approval.comment : undefined,
        date: toDay(approval.createdAt),
        mentorName: pick(locale, approval.reviewer.nameEn, approval.reviewer.nameAr),
      },
      completed: official && step.completedAt ? toDay(step.completedAt) : undefined,
      hint:
        step.hint && step.hintAuthor
          ? {
              text: step.hint,
              authorName: pick(locale, step.hintAuthor.nameEn, step.hintAuthor.nameAr),
            }
          : undefined,
      isOverdue: isOverdue({ dueDate, status: step.status }, today, kindAndState.state),
      isCurrent: step.id === currentStep?.id,
    };
  };

  const startDate = fromDateColumn(row.startDate);
  const groups = row.bigSteps.map((bigStep) => ({
    id: bigStep.id,
    title: pick(locale, bigStep.titleEn, bigStep.titleAr),
    steps: bigStep.steps.map(toStepView),
  }));
  const dates = getBigStepDates(groups, startDate);
  const views = groups.map((group, index) => ({
    ...group,
    ...dates[index],
    status: getBigStepStatus(group.steps),
    progress: getProgress(group.steps),
    isCurrent: group.steps.some((step) => step.isCurrent),
  }));
  const steps = views.flatMap((bigStep) => bigStep.steps);

  return {
    ...kindAndState,
    id: row.id,
    title: pick(locale, row.titleEn, row.titleAr),
    goal: pick(locale, row.goalEn, row.goalAr) || undefined,
    startDate,
    bigSteps: views,
    steps,
    progress: getProgress(steps),
  };
}

/**
 * The newest mentor comment: written feedback, or a comment on a review, which stays after the
 * step is resubmitted. Only official paths count. Given a big step, only its steps' comments.
 */
async function getLatestFeedback(
  locale: Locale,
  viewer: Viewer,
  traineeId: string,
  bigStepId?: string,
): Promise<Feedback | undefined> {
  // Steps of the trainee's own official paths.
  const step = {
    bigStepId,
    bigStep: { path: { AND: [readablePaths(viewer), { traineeId, state: "official" }] } },
  } satisfies Prisma.StepWhereInput;
  const [written, reviews] = await Promise.all([
    getDb().feedback.findFirst({
      where: {
        traineeId,
        trainee: readableTrainees(viewer),
        ...(bigStepId === undefined ? { OR: [{ stepId: null }, { step }] } : { step }),
      },
      orderBy: newestFirst,
      select: { comment: true, createdAt: true, author: { select: names } },
    }),
    getDb().stepReview.findMany({
      where: { step, comment: { not: null } },
      orderBy: newestFirst,
      select: { comment: true, createdAt: true, reviewer: { select: names } },
    }),
  ]);
  // An approval's comment may be blank, which the query cannot tell.
  const review = reviews.find(({ comment }) => comment!.trim());
  const latest = [
    ...(written ? [written] : []),
    ...(review
      ? [{ comment: review.comment!, createdAt: review.createdAt, author: review.reviewer }]
      : []),
  ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  return (
    latest && {
      comment: latest.comment,
      date: toDay(latest.createdAt),
      mentorName: pick(locale, latest.author.nameEn, latest.author.nameAr),
    }
  );
}

/** The role's skills below the required level. A skill no mentor has rated has nothing to compare. */
async function getGaps(
  locale: Locale,
  viewer: Viewer,
  traineeId: string,
  where: Prisma.RoleSkillWhereInput,
): Promise<SkillRating[]> {
  const trainee = { AND: [readableTrainees(viewer), { id: traineeId }] };
  const rows = await getDb().roleSkill.findMany({
    where: { ...where, jobRole: { people: { some: trainee } } },
    orderBy: { skillId: "asc" },
    select: {
      requiredLevel: true,
      skill: {
        select: {
          id: true,
          ...names,
          ratings: {
            where: { trainee },
            orderBy: newestFirst,
            select: { level: true, raterId: true, rater: { select: { role: true } } },
          },
        },
      },
    },
  });
  const rated = rows.flatMap(({ requiredLevel, skill }) => {
    const mentor = skill.ratings.find(({ rater }) => rater.role === "mentor");
    if (!mentor) return [];
    const self = skill.ratings.find(({ raterId }) => raterId === traineeId);
    return [
      {
        id: skill.id,
        name: pick(locale, skill.nameEn, skill.nameAr),
        requiredLevel: requiredLevel as SkillLevel,
        mentorRating: mentor.level as SkillLevel,
        selfRating: self?.level as SkillLevel | undefined,
      },
    ];
  });
  return getSkillGaps(rated);
}

/** Who else can read a trainee's dashboard. */
async function getViewers(locale: Locale, trainee: Viewer): Promise<Viewers> {
  const people = await getDb().person.findMany({
    where: readableStaff(trainee),
    orderBy: byName,
    select: { role: true, ...names },
  });
  const named = (role: "mentor" | "admin") =>
    people.filter((person) => person.role === role).map((p) => pick(locale, p.nameEn, p.nameAr));
  return { mentors: named("mentor"), admins: named("admin") };
}

/** A trainee's name, or undefined when the viewer may not read them. */
export async function getTraineeName(locale: Locale, viewer: Viewer, traineeId: string) {
  const trainee = await getDb().person.findFirst({
    where: { AND: [readableTrainees(viewer), { id: traineeId }] },
    select: names,
  });
  return trainee ? pick(locale, trainee.nameEn, trainee.nameAr) : undefined;
}

/** The trainees a mentor or the admin may read, each with their main path. */
export async function getTraineeList(locale: Locale, viewer: Viewer): Promise<TraineeSummary[]> {
  const trainees = await getDb().person.findMany({
    where: readableTrainees(viewer),
    orderBy: byName,
    select: {
      id: true,
      ...names,
      paths: {
        where: readablePaths(viewer),
        select: {
          kind: true,
          state: true,
          titleEn: true,
          titleAr: true,
          bigSteps: { select: { steps: { select: { status: true, needsApproval: true } } } },
        },
      },
    },
  });
  return trainees.map(({ id, nameEn, nameAr, paths }) => {
    const stepsOf = (path: (typeof paths)[number]) => path.bigSteps.flatMap((b) => b.steps);
    const main = paths.find(({ kind }) => kind !== "self_learning");
    const waiting = countWaiting(paths.filter(({ state }) => state === "official").flatMap(stepsOf));
    return {
      id,
      name: pick(locale, nameEn, nameAr),
      path: main && {
        title: pick(locale, main.titleEn, main.titleAr),
        progress: getProgress(stepsOf(main)),
      },
      waiting: waiting || undefined,
    };
  });
}

/**
 * A trainee's dashboard, their own unless `traineeId` says whose. Undefined when the viewer may
 * not read that trainee, exactly as when there is none.
 */
export async function getTraineeDashboard(
  locale: Locale,
  viewer: Viewer,
  traineeId = viewer.id,
): Promise<TraineeDashboard | undefined> {
  const trainee = await loadTrainee(viewer, traineeId, {});
  if (!trainee) return undefined;
  const today = toDay(new Date());

  const main = trainee.paths.find(({ kind }) => kind !== "self_learning");
  const [skillGaps, latestFeedback, viewers] = await Promise.all([
    getGaps(locale, viewer, traineeId, {}),
    getLatestFeedback(locale, viewer, traineeId),
    // A trainee can only be here on their own dashboard.
    viewer.role === "trainee" ? getViewers(locale, viewer) : undefined,
  ]);

  return {
    today,
    traineeName: pick(locale, trainee.nameEn, trainee.nameAr),
    path: main && toPathView(main, locale, today),
    skillGaps,
    latestFeedback,
    viewers,
    tracks: trainee.paths
      .filter(({ kind }) => kind === "self_learning")
      .map((track) => toPathView(track, locale, today)),
  };
}

// `cache` lets a page and its metadata share one load within a request.

/** One self-learning track, or undefined when the viewer can read no such track of that trainee. */
export const getTrack = cache(
  async (
    locale: Locale,
    viewer: Viewer,
    trackId: string,
    traineeId: string = viewer.id,
  ): Promise<PathView | undefined> => {
    const trainee = await loadTrainee(viewer, traineeId, { id: trackId, kind: "self_learning" });
    const track = trainee?.paths[0];
    return track && toPathView(track, locale, toDay(new Date()));
  },
);

/** One big step of the main path, or of a track when its id is given, with what belongs to it. */
export const getBigStep = cache(
  async (
    locale: Locale,
    viewer: Viewer,
    bigStepId: string,
    trackId?: string,
    traineeId: string = viewer.id,
  ) => {
    const trainee = await loadTrainee(
      viewer,
      traineeId,
      trackId === undefined
        ? { kind: { not: "self_learning" }, bigSteps: { some: { id: bigStepId } } }
        : // The same limit as getTrack's, so a track's access check covers this page too.
          { id: trackId, kind: "self_learning" },
    );
    const row = trainee?.paths[0];
    const source = row?.bigSteps.find(({ id }) => id === bigStepId);
    if (!row || !source) return undefined;

    const today = toDay(new Date());
    const path = toPathView(row, locale, today);
    const skillIds = source.steps.flatMap(({ skill }) => (skill ? [skill.id] : []));
    const [skillGaps, latestFeedback] = await Promise.all([
      getGaps(locale, viewer, traineeId, { skillId: { in: skillIds } }),
      getLatestFeedback(locale, viewer, traineeId, bigStepId),
    ]);

    return {
      today,
      // Who may act here. The server checks again on every change.
      actor:
        path.state === "official" && viewer.role !== "admin" ? viewer.role : undefined,
      traineeName: pick(locale, trainee.nameEn, trainee.nameAr),
      path,
      bigStep: path.bigSteps.find(({ id }) => id === bigStepId)!,
      latestFeedback,
      skillGaps,
    };
  },
);
