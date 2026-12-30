import { companyTimeZone } from "@/config/time-zone";
import type { Locale } from "@/i18n/routing";
import {
  getBigStepDates,
  getBigStepStatus,
  getCurrentStep,
  getProgress,
  getSkillGaps,
  isOverdue,
} from "./progress";
import { sampleData, type SamplePath, type SampleStep } from "./sample-data";
import type { DateString, Feedback, PathStep, PathView, TraineeDashboard } from "./types";

function getToday(): DateString {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: companyTimeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)!.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function addDays(date: DateString, days: number): DateString {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function skillName(id: string | undefined, locale: Locale) {
  return sampleData.skills.find((skill) => skill.id === id)?.name[locale];
}

function toPathView(
  { id, title, goal, startsInDays, bigSteps, ...kindAndState }: SamplePath,
  locale: Locale,
  today: DateString,
): PathView {
  const currentStep = getCurrentStep(bigSteps.flatMap((bigStep) => bigStep.steps));
  const toStepView = ({ dueInDays, skillId, returned, hint, ...step }: SampleStep): PathStep => {
    const dueDate = dueInDays === undefined ? undefined : addDays(today, dueInDays);
    return {
      id: step.id,
      title: step.title[locale],
      description: step.description?.[locale],
      dueDate,
      status: step.status,
      link: step.link,
      notes: step.notes?.[locale],
      skill: skillName(skillId, locale),
      returned: returned && {
        comment: returned.comment[locale],
        date: addDays(today, returned.inDays),
      },
      hint: hint && { text: hint.text[locale], authorName: hint.authorName[locale] },
      isOverdue: isOverdue({ dueDate, status: step.status }, today, kindAndState.state),
      isCurrent: step.id === currentStep?.id,
    };
  };

  const startDate = startsInDays === undefined ? undefined : addDays(today, startsInDays);
  const groups = bigSteps.map((bigStep) => ({
    id: bigStep.id,
    title: bigStep.title[locale],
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
    id,
    title: title[locale],
    goal: goal?.[locale],
    startDate,
    bigSteps: views,
    steps,
    progress: getProgress(steps),
  };
}

/** The newest of the written comments and the comments on returned steps: both are mentor feedback. */
function getLatestFeedback(
  steps: PathStep[],
  written: typeof sampleData.feedback,
  locale: Locale,
  today: DateString,
): Feedback | undefined {
  const mentorName = sampleData.mentorName[locale];
  return [
    ...written.map(({ comment, inDays }) => ({
      comment: comment[locale],
      date: addDays(today, inDays),
      mentorName,
    })),
    ...steps.flatMap(({ returned }) => (returned ? [{ ...returned, mentorName }] : [])),
  ].sort((a, b) => b.date.localeCompare(a.date))[0];
}

function getGaps(skills: typeof sampleData.skills, locale: Locale) {
  return getSkillGaps(skills).map((skill) => ({ ...skill, name: skill.name[locale] }));
}

/** The only way pages get dashboard data. It serves the sample data until the database exists. */
export async function getTraineeDashboard(locale: Locale): Promise<TraineeDashboard> {
  const { traineeName, mentorName, path, skills, feedback, tracks } = sampleData;
  const today = getToday();

  const companyPath = toPathView(path, locale, today);
  const trackViews = tracks.map((track) => toPathView(track, locale, today));
  const officialPaths = [companyPath, ...trackViews.filter((track) => track.state === "official")];
  const officialSteps = officialPaths.flatMap((official) => official.steps);

  return {
    today,
    traineeName: traineeName[locale],
    mentorName: mentorName[locale],
    path: companyPath,
    skillGaps: getGaps(skills, locale),
    latestFeedback: getLatestFeedback(officialSteps, feedback, locale, today),
    tracks: trackViews,
  };
}

/** One of the current trainee's self-learning tracks, or undefined when they have no such track. */
export async function getTrack(locale: Locale, trackId: string): Promise<PathView | undefined> {
  // Build step 4 adds the access check here, so a private track never reaches anyone else.
  const track = sampleData.tracks.find(({ id }) => id === trackId);
  return track && toPathView(track, locale, getToday());
}

/** One big step of the main path, or of a track when its id is given, with what belongs to it. */
export async function getBigStep(locale: Locale, bigStepId: string, trackId?: string) {
  const today = getToday();
  const isMain = trackId === undefined;
  // A track comes through getTrack, so its access check covers this page too.
  const path = isMain
    ? toPathView(sampleData.path, locale, today)
    : await getTrack(locale, trackId);
  const source = isMain ? sampleData.path : sampleData.tracks.find(({ id }) => id === trackId);
  const bigStep = path?.bigSteps.find(({ id }) => id === bigStepId);
  const sourceSteps = source?.bigSteps.find(({ id }) => id === bigStepId)?.steps;
  if (!path || !bigStep || !sourceSteps) return undefined;

  const written = isMain
    ? sampleData.feedback.filter(({ stepId }) => sourceSteps.some(({ id }) => id === stepId))
    : [];
  const skills = sampleData.skills.filter(({ id }) =>
    sourceSteps.some(({ skillId }) => skillId === id),
  );

  return {
    today,
    path,
    bigStep,
    // As on the dashboard, only an official path's comments count as feedback.
    latestFeedback: getLatestFeedback(
      path.state === "official" ? bigStep.steps : [],
      written,
      locale,
      today,
    ),
    skillGaps: getGaps(skills, locale),
  };
}
