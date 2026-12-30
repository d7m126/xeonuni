import { companyTimeZone } from "@/config/time-zone";
import type { Locale } from "@/i18n/routing";
import {
  getCurrentStep,
  getProgress,
  getSkillGaps,
  isOverdue,
} from "./progress";
import { sampleData, type SamplePath } from "./sample-data";
import type { DateString, Feedback, PathView, TraineeDashboard } from "./types";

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
  { id, title, goal, weeks, steps, ...kindAndState }: SamplePath,
  locale: Locale,
  today: DateString,
): PathView {
  const currentStep = getCurrentStep(steps);
  return {
    ...kindAndState,
    id,
    title: title[locale],
    goal: goal?.[locale],
    weeks,
    steps: steps.map(({ dueInDays, skillId, returned, ...step }) => {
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
        isOverdue: isOverdue({ dueDate, status: step.status }, today, kindAndState.state),
        isCurrent: step.id === currentStep?.id,
      };
    }),
    progress: getProgress(steps),
  };
}

/** The only way pages get dashboard data. It serves the sample data until the database exists. */
export async function getTraineeDashboard(locale: Locale): Promise<TraineeDashboard> {
  const { traineeName, mentorName, path, skills, nextCheckInDays, feedback, tracks } = sampleData;
  const today = getToday();

  const companyPath = toPathView(path, locale, today);
  const trackViews = tracks.map((track) => toPathView(track, locale, today));
  const officialPaths = [companyPath, ...trackViews.filter((track) => track.state === "official")];

  // Comments on returned steps are mentor feedback too.
  const comments: Feedback[] = [
    ...feedback.map(({ comment, inDays, stepId }) => ({
      comment: comment[locale],
      date: addDays(today, inDays),
      mentorName: mentorName[locale],
      stepTitle: companyPath.steps.find((step) => step.id === stepId)?.title,
    })),
    ...officialPaths
      .flatMap((official) => official.steps)
      .flatMap(({ title, returned }) =>
        returned ? [{ ...returned, mentorName: mentorName[locale], stepTitle: title }] : [],
      ),
  ];

  return {
    today,
    traineeName: traineeName[locale],
    mentorName: mentorName[locale],
    path: companyPath,
    skillGaps: getSkillGaps(skills).map((skill) => ({ ...skill, name: skill.name[locale] })),
    nextCheckIn: addDays(today, nextCheckInDays),
    latestFeedback: comments.sort((a, b) => b.date.localeCompare(a.date))[0],
    tracks: trackViews,
  };
}

/** One of the current trainee's self-learning tracks, or undefined when they have no such track. */
export async function getTrack(locale: Locale, trackId: string): Promise<PathView | undefined> {
  // Build step 4 adds the access check here, so a private track never reaches anyone else.
  const track = sampleData.tracks.find(({ id }) => id === trackId);
  return track && toPathView(track, locale, getToday());
}
