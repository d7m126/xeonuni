// Every change to a step goes through here. Each one is a single UPDATE whose WHERE says who may
// make it and from which status, so forged ids, double clicks and two mentors at once change
// nothing. Free of Next.js imports: the server actions are a thin layer on top.
import type { Prisma } from "@/generated/prisma/client";
import { reviewableSteps, type Viewer, workableSteps } from "@/lib/access";
import { getDb } from "@/lib/db";
import { type ChangeResult, maxLengths } from "@/lib/step-limits";

export { type ChangeResult, maxLengths };

const ok = { outcome: "ok" } as const;
const refused = { outcome: "refused" } as const;

/** Callers can send anything, and Prisma drops a filter whose value is undefined. */
const isId = (value: unknown): value is string => typeof value === "string" && /^[\w-]+$/.test(value);

/** What was typed, with blank as empty. The database cannot store a NUL character. */
const clean = (value: unknown) =>
  typeof value === "string" ? value.replaceAll("\0", "").replaceAll("\r\n", "\n").trim() : "";

/** Changes one step if `allowed` still matches it, then saves what goes with the change. */
async function changeStep(
  stepId: string,
  allowed: Prisma.StepWhereInput,
  data: Prisma.StepUpdateManyMutationInput,
  save?: (tx: Prisma.TransactionClient) => Promise<unknown>,
) {
  return getDb().$transaction(async (tx) => {
    const { count } = await tx.step.updateMany({ where: { AND: [{ id: stepId }, allowed] }, data });
    if (count !== 1) return false;
    await save?.(tx);
    return true;
  });
}

export async function startStep(viewer: Viewer, stepId: unknown): Promise<ChangeResult> {
  if (!isId(stepId)) return refused;
  const changed = await changeStep(
    stepId,
    { AND: [workableSteps(viewer), { status: "todo" }] },
    { status: "in_progress" },
  );
  return changed ? ok : refused;
}

export async function markStepDone(viewer: Viewer, stepId: unknown): Promise<ChangeResult> {
  if (!isId(stepId)) return refused;
  const changed = await changeStep(
    stepId,
    { AND: [workableSteps(viewer), { status: "in_progress", needsApproval: false }] },
    { status: "done", completedAt: new Date() },
  );
  return changed ? ok : refused;
}

export async function sendStep(
  viewer: Viewer,
  stepId: unknown,
  input: { note?: unknown; link?: unknown },
): Promise<ChangeResult> {
  if (!isId(stepId)) return refused;
  const note = clean(input.note);
  const link = clean(input.link);
  const errors: Extract<ChangeResult, { outcome: "invalid" }>["errors"] = {};
  if (!note && !link) errors.form = "empty";
  if (note.length > maxLengths.note) errors.note = "tooLong";
  if (link.length > maxLengths.link) errors.link = "tooLong";
  else if (link && !(/^https?:\/\//i.test(link) && URL.canParse(link))) errors.link = "badLink";
  if (Object.keys(errors).length > 0) return { outcome: "invalid", errors };

  const changed = await changeStep(
    stepId,
    { AND: [workableSteps(viewer), { status: "in_progress", needsApproval: true }] },
    { status: "waiting_review" },
    (tx) => tx.stepSubmission.create({ data: { stepId, note: note || null, link: link || null } }),
  );
  return changed ? ok : refused;
}

export async function reviewSubmission(
  viewer: Viewer,
  submissionId: unknown,
  input: { decision?: unknown; comment?: unknown },
): Promise<ChangeResult> {
  const { decision } = input;
  if (!isId(submissionId) || (decision !== "approved" && decision !== "returned")) return refused;
  const comment = clean(input.comment);
  if (comment.length > maxLengths.comment) {
    return { outcome: "invalid", errors: { comment: "tooLong" } };
  }
  if (decision === "returned" && !comment) {
    return { outcome: "invalid", errors: { comment: "commentMissing" } };
  }

  const submission = await getDb().stepSubmission.findUnique({
    where: { id: submissionId },
    select: { stepId: true },
  });
  if (!submission) return refused;
  const { stepId } = submission;
  const changed = await changeStep(
    stepId,
    {
      AND: [
        reviewableSteps(viewer),
        {
          status: "waiting_review",
          needsApproval: true,
          submissions: { some: { id: submissionId, review: { is: null } } },
        },
      ],
    },
    { status: decision === "approved" ? "done" : "in_progress" },
    (tx) =>
      tx.stepReview.create({
        data: { stepId, submissionId, reviewerId: viewer.id, decision, comment: comment || null },
      }),
  );
  if (changed) return ok;
  const answered = await getDb().stepReview.findFirst({
    where: { submissionId, step: reviewableSteps(viewer) },
    select: { reviewerId: true, decision: true, comment: true },
  });
  if (!answered) return refused;
  if (answered.reviewerId !== viewer.id) return { outcome: "answered" };
  // A retry after a lost reply, or a second tab: the same answer is already saved.
  const same = answered.decision === decision && clean(answered.comment) === comment;
  return same ? ok : { outcome: "answeredByYou" };
}
