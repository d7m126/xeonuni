// Empties the app's tables and fills them with the sample data.
import { companyTimeZone } from "../src/config/time-zone";
import { PrismaClient } from "../src/generated/prisma/client";
import { createAdapter } from "../src/lib/db-adapter";
import { localDatabaseUrl } from "../src/lib/local-database";
import * as data from "./sample-data";

try {
  process.loadEnvFile();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

/** The database's address, only if it is on this computer: seeding deletes everything in it. */
function seedDatabaseUrl() {
  const url = localDatabaseUrl(process.env.DATABASE_URL);
  if (url === undefined) {
    console.error(
      "Not seeding: it deletes all data, so DATABASE_URL must point to a PostgreSQL database on this computer (localhost, 127.0.0.1 or ::1).",
    );
    process.exit(1);
  }
  return url;
}

const today = new Intl.DateTimeFormat("en-CA", { timeZone: companyTimeZone }).format(new Date());

function day(offset: number) {
  const date = new Date(`${today}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

/** A moment on that day, never in the future: 09:00 UTC is around midday for the company. */
function moment(offset: number) {
  const date = day(offset);
  date.setUTCHours(9);
  return new Date(Math.min(date.getTime(), Date.now()));
}

const names = ({ en, ar }: data.Text) => ({ nameEn: en, nameAr: ar });
const titles = ({ en, ar }: data.Text) => ({ titleEn: en, titleAr: ar });

async function main() {
  const db = new PrismaClient({ adapter: createAdapter(seedDatabaseUrl()) });

  try {
    await db.$transaction(
      async (tx) => {
        // Rows that point to others go first.
        await tx.feedback.deleteMany();
        await tx.stepReview.deleteMany();
        await tx.stepSubmission.deleteMany();
        await tx.step.deleteMany();
        await tx.bigStep.deleteMany();
        await tx.learningPath.deleteMany();
        await tx.skillRating.deleteMany();
        await tx.roleSkill.deleteMany();
        await tx.mentorAssignment.deleteMany();
        await tx.person.deleteMany();
        await tx.jobRole.deleteMany();
        await tx.skill.deleteMany();

        await tx.jobRole.create({ data: { id: data.jobRole.id, ...names(data.jobRole.name) } });
        await tx.skill.createMany({
          data: data.skills.map(({ id, name }) => ({ id, ...names(name) })),
        });
        await tx.roleSkill.createMany({
          data: data.skills.map(({ id, requiredLevel }) => ({
            jobRoleId: data.jobRole.id,
            skillId: id,
            requiredLevel,
          })),
        });
        await tx.person.createMany({
          data: data.people.map(({ name, ...person }) => ({ ...person, ...names(name) })),
        });
        await tx.mentorAssignment.createMany({ data: data.mentorAssignments });
        await tx.skillRating.createMany({
          data: data.ratings.map(({ inDays, ...rating }) => ({
            ...rating,
            createdAt: moment(inDays),
          })),
        });

        for (const { bigSteps, title, goal, startsInDays, ...path } of data.paths) {
          await tx.learningPath.create({
            data: {
              ...path,
              ...titles(title),
              goalEn: goal?.en,
              goalAr: goal?.ar,
              startDate: startsInDays === undefined ? undefined : day(startsInDays),
            },
          });
          for (const [bigStepIndex, { steps, ...bigStep }] of bigSteps.entries()) {
            await tx.bigStep.create({
              data: {
                id: bigStep.id,
                pathId: path.id,
                position: bigStepIndex + 1,
                ...titles(bigStep.title),
              },
            });
            for (const [stepIndex, step] of steps.entries()) {
              const { title, description, dueInDays, hint, returned, ...rest } = step;
              await tx.step.create({
                data: {
                  ...rest,
                  bigStepId: bigStep.id,
                  position: stepIndex + 1,
                  ...titles(title),
                  descriptionEn: description?.en,
                  descriptionAr: description?.ar,
                  dueDate: dueInDays === undefined ? undefined : day(dueInDays),
                  hint: hint?.text,
                  hintAuthorId: hint?.authorId,
                },
              });
              // What was sent for review, made from the step's own entry.
              const submission =
                returned || step.status === "waiting_review"
                  ? await tx.stepSubmission.create({
                      data: {
                        // Fixed, so that seeding twice gives the same rows.
                        id: `${step.id}-sent`,
                        stepId: step.id,
                        note: `My work on: ${title.en ?? title.ar}`,
                        link: step.link ?? `https://example.com/${step.id}`,
                        createdAt: moment((returned?.inDays ?? 0) - 1),
                      },
                    })
                  : undefined;
              if (returned) {
                await tx.stepReview.create({
                  data: {
                    submissionId: submission!.id,
                    stepId: step.id,
                    reviewerId: returned.reviewerId,
                    decision: "returned",
                    comment: returned.comment,
                    createdAt: moment(returned.inDays),
                  },
                });
              }
            }
          }
        }

        await tx.feedback.createMany({
          data: data.feedback.map(({ inDays, ...entry }) => ({
            ...entry,
            createdAt: moment(inDays),
          })),
        });
      },
      { timeout: 30_000 },
    );
    console.log("Sample data loaded.");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
