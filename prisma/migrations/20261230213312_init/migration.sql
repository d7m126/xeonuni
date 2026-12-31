-- CreateEnum
CREATE TYPE "Role" AS ENUM ('trainee', 'mentor', 'admin');

-- CreateEnum
CREATE TYPE "PathKind" AS ENUM ('company', 'shared_plan', 'self_learning');

-- CreateEnum
CREATE TYPE "PathState" AS ENUM ('private', 'shared', 'waiting_approval', 'official');

-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('todo', 'in_progress', 'waiting_review', 'done');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('approved', 'returned');

-- CreateTable
CREATE TABLE "Person" (
    "id" TEXT NOT NULL,
    "nameEn" TEXT,
    "nameAr" TEXT,
    "role" "Role" NOT NULL,
    "jobRoleId" TEXT,

    CONSTRAINT "Person_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MentorAssignment" (
    "mentorId" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,

    CONSTRAINT "MentorAssignment_pkey" PRIMARY KEY ("mentorId","traineeId")
);

-- CreateTable
CREATE TABLE "JobRole" (
    "id" TEXT NOT NULL,
    "nameEn" TEXT,
    "nameAr" TEXT,

    CONSTRAINT "JobRole_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Skill" (
    "id" TEXT NOT NULL,
    "nameEn" TEXT,
    "nameAr" TEXT,

    CONSTRAINT "Skill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoleSkill" (
    "jobRoleId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "requiredLevel" INTEGER NOT NULL,

    CONSTRAINT "RoleSkill_pkey" PRIMARY KEY ("jobRoleId","skillId")
);

-- CreateTable
CREATE TABLE "SkillRating" (
    "id" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "skillId" TEXT NOT NULL,
    "raterId" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SkillRating_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LearningPath" (
    "id" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "kind" "PathKind" NOT NULL,
    "state" "PathState" NOT NULL,
    "titleEn" TEXT,
    "titleAr" TEXT,
    "goalEn" TEXT,
    "goalAr" TEXT,
    "startDate" DATE,

    CONSTRAINT "LearningPath_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BigStep" (
    "id" TEXT NOT NULL,
    "pathId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "titleEn" TEXT,
    "titleAr" TEXT,

    CONSTRAINT "BigStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Step" (
    "id" TEXT NOT NULL,
    "bigStepId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "titleEn" TEXT,
    "titleAr" TEXT,
    "descriptionEn" TEXT,
    "descriptionAr" TEXT,
    "dueDate" DATE,
    "status" "StepStatus" NOT NULL DEFAULT 'todo',
    "link" TEXT,
    "notes" TEXT,
    "skillId" TEXT,
    "hint" TEXT,
    "hintAuthorId" TEXT,

    CONSTRAINT "Step_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StepReview" (
    "id" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StepReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Feedback" (
    "id" TEXT NOT NULL,
    "traineeId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "comment" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "stepId" TEXT,

    CONSTRAINT "Feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MentorAssignment_traineeId_idx" ON "MentorAssignment"("traineeId");

-- CreateIndex
CREATE INDEX "SkillRating_traineeId_idx" ON "SkillRating"("traineeId");

-- CreateIndex
CREATE INDEX "LearningPath_traineeId_idx" ON "LearningPath"("traineeId");

-- CreateIndex
CREATE INDEX "BigStep_pathId_position_idx" ON "BigStep"("pathId", "position");

-- CreateIndex
CREATE INDEX "Step_bigStepId_position_idx" ON "Step"("bigStepId", "position");

-- CreateIndex
CREATE INDEX "StepReview_stepId_idx" ON "StepReview"("stepId");

-- CreateIndex
CREATE INDEX "Feedback_traineeId_idx" ON "Feedback"("traineeId");

-- CreateIndex
CREATE INDEX "Feedback_stepId_idx" ON "Feedback"("stepId");

-- AddForeignKey
ALTER TABLE "Person" ADD CONSTRAINT "Person_jobRoleId_fkey" FOREIGN KEY ("jobRoleId") REFERENCES "JobRole"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentorAssignment" ADD CONSTRAINT "MentorAssignment_mentorId_fkey" FOREIGN KEY ("mentorId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MentorAssignment" ADD CONSTRAINT "MentorAssignment_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleSkill" ADD CONSTRAINT "RoleSkill_jobRoleId_fkey" FOREIGN KEY ("jobRoleId") REFERENCES "JobRole"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoleSkill" ADD CONSTRAINT "RoleSkill_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillRating" ADD CONSTRAINT "SkillRating_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillRating" ADD CONSTRAINT "SkillRating_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SkillRating" ADD CONSTRAINT "SkillRating_raterId_fkey" FOREIGN KEY ("raterId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LearningPath" ADD CONSTRAINT "LearningPath_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BigStep" ADD CONSTRAINT "BigStep_pathId_fkey" FOREIGN KEY ("pathId") REFERENCES "LearningPath"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Step" ADD CONSTRAINT "Step_bigStepId_fkey" FOREIGN KEY ("bigStepId") REFERENCES "BigStep"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Step" ADD CONSTRAINT "Step_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "Skill"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Step" ADD CONSTRAINT "Step_hintAuthorId_fkey" FOREIGN KEY ("hintAuthorId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StepReview" ADD CONSTRAINT "StepReview_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "Step"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StepReview" ADD CONSTRAINT "StepReview_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_traineeId_fkey" FOREIGN KEY ("traineeId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "Person"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Feedback" ADD CONSTRAINT "Feedback_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "Step"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Rules Prisma cannot write in schema.prisma, added by hand. `~ '\S'` means "not blank";
-- a CHECK passes on NULL, so a missing second language is allowed.

-- At least one language for every name and title.
ALTER TABLE "Person" ADD CONSTRAINT "Person_name_check"
  CHECK (num_nonnulls("nameEn", "nameAr") > 0 AND "nameEn" ~ '\S' AND "nameAr" ~ '\S');
ALTER TABLE "JobRole" ADD CONSTRAINT "JobRole_name_check"
  CHECK (num_nonnulls("nameEn", "nameAr") > 0 AND "nameEn" ~ '\S' AND "nameAr" ~ '\S');
ALTER TABLE "Skill" ADD CONSTRAINT "Skill_name_check"
  CHECK (num_nonnulls("nameEn", "nameAr") > 0 AND "nameEn" ~ '\S' AND "nameAr" ~ '\S');
ALTER TABLE "LearningPath" ADD CONSTRAINT "LearningPath_title_check"
  CHECK (num_nonnulls("titleEn", "titleAr") > 0 AND "titleEn" ~ '\S' AND "titleAr" ~ '\S');
ALTER TABLE "BigStep" ADD CONSTRAINT "BigStep_title_check"
  CHECK (num_nonnulls("titleEn", "titleAr") > 0 AND "titleEn" ~ '\S' AND "titleAr" ~ '\S');
ALTER TABLE "Step" ADD CONSTRAINT "Step_title_check"
  CHECK (num_nonnulls("titleEn", "titleAr") > 0 AND "titleEn" ~ '\S' AND "titleAr" ~ '\S');

-- Skill levels run from 1 to 3.
ALTER TABLE "RoleSkill" ADD CONSTRAINT "RoleSkill_requiredLevel_check"
  CHECK ("requiredLevel" BETWEEN 1 AND 3);
ALTER TABLE "SkillRating" ADD CONSTRAINT "SkillRating_level_check"
  CHECK ("level" BETWEEN 1 AND 3);

-- A company path is always official; a shared plan is waiting for approval or official.
ALTER TABLE "LearningPath" ADD CONSTRAINT "LearningPath_state_check"
  CHECK (
    ("kind" <> 'company' OR "state" = 'official')
    AND ("kind" <> 'shared_plan' OR "state" IN ('waiting_approval', 'official'))
  );

-- At most one main (not self-learning) path per trainee.
CREATE UNIQUE INDEX "LearningPath_one_main_key" ON "LearningPath" ("traineeId")
  WHERE "kind" <> 'self_learning';

-- A returned step has a comment.
ALTER TABLE "StepReview" ADD CONSTRAINT "StepReview_returned_comment_check"
  CHECK ("decision" <> 'returned' OR ("comment" IS NOT NULL AND "comment" ~ '\S'));

-- A hint and its author go together.
ALTER TABLE "Step" ADD CONSTRAINT "Step_hint_author_check"
  CHECK (("hint" IS NULL) = ("hintAuthorId" IS NULL));

-- A mentor is not their own trainee.
ALTER TABLE "MentorAssignment" ADD CONSTRAINT "MentorAssignment_not_self_check"
  CHECK ("mentorId" <> "traineeId");
