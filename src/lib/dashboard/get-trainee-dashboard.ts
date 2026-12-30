import { companyTimeZone } from "@/config/time-zone";
import type { Locale } from "@/i18n/routing";
import {
  getCurrentStep,
  getNextTrackStep,
  getSkillGaps,
  getTrackProgress,
  isOverdue,
} from "./progress";
import { sampleData } from "./sample-data";
import type { DateString, Feedback, TraineeDashboard } from "./types";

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

/** The only way pages get dashboard data. It serves the sample data until the database exists. */
export async function getTraineeDashboard(locale: Locale): Promise<TraineeDashboard> {
  const { traineeName, mentorName, path, skills, nextCheckInDays, feedback, tracks } = sampleData;
  const today = getToday();
  const skillName = (id?: string) => skills.find((skill) => skill.id === id)?.name[locale];
  const currentStep = getCurrentStep(path.steps);

  const steps = path.steps.map(({ id, title, description, dueInDays, status, skillId, returned }) => {
    const dueDate = addDays(today, dueInDays);
    return {
      id,
      title: title[locale],
      description: description[locale],
      dueDate,
      status,
      skill: skillName(skillId),
      returned: returned && {
        comment: returned.comment[locale],
        date: addDays(today, returned.inDays),
      },
      isOverdue: isOverdue({ dueDate, status }, today),
      isCurrent: id === currentStep?.id,
    };
  });

  // Comments on returned steps are mentor feedback too.
  const comments: Feedback[] = [
    ...feedback.map(({ comment, inDays, stepId }) => ({
      comment: comment[locale],
      date: addDays(today, inDays),
      mentorName: mentorName[locale],
      stepTitle: steps.find((step) => step.id === stepId)?.title,
    })),
    ...steps.flatMap(({ title, returned }) =>
      returned ? [{ ...returned, mentorName: mentorName[locale], stepTitle: title }] : [],
    ),
  ];

  return {
    today,
    traineeName: traineeName[locale],
    mentorName: mentorName[locale],
    path: { title: path.title[locale], weeks: path.weeks, steps },
    skillGaps: getSkillGaps(skills).map((skill) => ({ ...skill, name: skill.name[locale] })),
    nextCheckIn: addDays(today, nextCheckInDays),
    latestFeedback: comments.sort((a, b) => b.date.localeCompare(a.date))[0],
    tracks: tracks.map((track) => {
      const trackSteps = track.steps.map(
        ({ id, title, done, link, notes, targetInDays, skillId }) => ({
          id,
          title: title[locale],
          done,
          link,
          notes: notes?.[locale],
          targetDate: targetInDays === undefined ? undefined : addDays(today, targetInDays),
          skill: skillName(skillId),
        }),
      );
      return {
        id: track.id,
        name: track.name[locale],
        goal: track.goal[locale],
        isPublic: track.isPublic,
        steps: trackSteps,
        progress: getTrackProgress(trackSteps),
        nextStep: getNextTrackStep(trackSteps),
      };
    }),
  };
}
