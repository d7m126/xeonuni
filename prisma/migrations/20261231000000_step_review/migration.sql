-- AlterTable
ALTER TABLE "Step" ADD COLUMN     "completedAt" TIMESTAMPTZ(3),
ADD COLUMN     "needsApproval" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "StepReview" ADD COLUMN     "submissionId" TEXT;

-- CreateTable
CREATE TABLE "StepSubmission" (
    "id" TEXT NOT NULL,
    "stepId" TEXT NOT NULL,
    "note" TEXT,
    "link" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StepSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StepSubmission_stepId_idx" ON "StepSubmission"("stepId");

-- CreateIndex
CREATE UNIQUE INDEX "StepReview_submissionId_key" ON "StepReview"("submissionId");

-- AddForeignKey
ALTER TABLE "StepSubmission" ADD CONSTRAINT "StepSubmission_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "Step"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StepReview" ADD CONSTRAINT "StepReview_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "StepSubmission"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Added by hand: something is sent, a note or a link, and neither is blank.
ALTER TABLE "StepSubmission" ADD CONSTRAINT "StepSubmission_content_check"
  CHECK (num_nonnulls("note", "link") > 0 AND "note" ~ '\S' AND "link" ~ '\S');
