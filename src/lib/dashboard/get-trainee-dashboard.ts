import { cache } from "react";
import { companyTimeZone } from "@/config/time-zone";
import type { Prisma } from "@/generated/prisma/client";
import type { Locale } from "@/i18n/routing";
import { getDb } from "@/lib/db";
import {
  getBigStepDates,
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
} from "./types";

/** The sample trainee, until build step 4 brings "view as". Every query below is limited to them. */
const traineeId = "omar";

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
const pick = (locale: Locale, en: string | null, ar: string | null) => {
  const [own, other] = locale === "ar" ? [ar, en] : [en, ar];
  return (own?.trim() ? own : other) ?? "";
};

const names = { nameEn: true, nameAr: true } as const;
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

/** The trainee with those of their own paths that match. */
async function loadTrainee(where: Prisma.LearningPathWhereInput) {
  const trainee = await getDb().person.findUnique({
    where: { id: traineeId, role: "trainee" },
    select: { ...names, paths: { where, orderBy: { id: "asc" }, select: pathSelect } },
  });
  // Shown as the error page: an empty database is a setup mistake, not a missing page.
  if (!trainee) throw new Error(`No trainee "${traineeId}" in the database. Run npm run db:seed.`);
  return trainee;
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
  bigStepId?: string,
): Promise<Feedback | undefined> {
  // Steps of the trainee's own official paths.
  const step = {
    bigStepId,
    bigStep: { path: { traineeId, state: "official" } },
  } satisfies Prisma.StepWhereInput;
  const [written, reviews] = await Promise.all([
    getDb().feedback.findFirst({
      where: { traineeId, ...(bigStepId === undefined ? { OR: [{ stepId: null }, { step }] } : { step }) },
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
async function getGaps(locale: Locale, where: Prisma.RoleSkillWhereInput): Promise<SkillRating[]> {
  const rows = await getDb().roleSkill.findMany({
    where: { ...where, jobRole: { people: { some: { id: traineeId } } } },
    orderBy: { skillId: "asc" },
    select: {
      requiredLevel: true,
      skill: {
        select: {
          id: true,
          ...names,
          ratings: {
            where: { traineeId },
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

/** The only way pages get dashboard data. */
export async function getTraineeDashboard(locale: Locale): Promise<TraineeDashboard> {
  const trainee = await loadTrainee({});
  const today = toDay(new Date());

  const main = trainee.paths.find(({ kind }) => kind !== "self_learning");
  if (!main) throw new Error(`Trainee "${traineeId}" has no learning path. Run npm run db:seed.`);
  const [skillGaps, latestFeedback] = await Promise.all([
    getGaps(locale, {}),
    getLatestFeedback(locale),
  ]);

  return {
    today,
    traineeName: pick(locale, trainee.nameEn, trainee.nameAr),
    path: toPathView(main, locale, today),
    skillGaps,
    latestFeedback,
    tracks: trainee.paths
      .filter(({ kind }) => kind === "self_learning")
      .map((track) => toPathView(track, locale, today)),
  };
}

// `cache` lets a page and its metadata share one load within a request.

/** One of the current trainee's self-learning tracks, or undefined when they have no such track. */
export const getTrack = cache(async (locale: Locale, trackId: string): Promise<PathView | undefined> => {
  // Build step 4 adds the access check here, so a private track never reaches anyone else.
  const [track] = (await loadTrainee({ id: trackId, kind: "self_learning" })).paths;
  return track && toPathView(track, locale, toDay(new Date()));
});

/** One big step of the main path, or of a track when its id is given, with what belongs to it. */
export const getBigStep = cache(async (locale: Locale, bigStepId: string, trackId?: string) => {
  const [row] = (
    await loadTrainee(
      trackId === undefined
        ? { kind: { not: "self_learning" }, bigSteps: { some: { id: bigStepId } } }
        : // The same limit as getTrack's, so a track's access check covers this page too.
          { id: trackId, kind: "self_learning" },
    )
  ).paths;
  const source = row?.bigSteps.find(({ id }) => id === bigStepId);
  if (!source) return undefined;

  const today = toDay(new Date());
  const path = toPathView(row, locale, today);
  const skillIds = source.steps.flatMap(({ skill }) => (skill ? [skill.id] : []));
  const [skillGaps, latestFeedback] = await Promise.all([
    getGaps(locale, { skillId: { in: skillIds } }),
    getLatestFeedback(locale, bigStepId),
  ]);

  return {
    today,
    path,
    bigStep: path.bigSteps.find(({ id }) => id === bigStepId)!,
    latestFeedback,
    skillGaps,
  };
});
