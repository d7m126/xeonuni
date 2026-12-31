"use server";

import { refresh } from "next/cache";
import type { Viewer } from "@/lib/access";
import * as changes from "@/lib/step-changes";
import { getViewer } from "@/lib/viewer";

/** Anyone can call these, so the viewer comes from the server, never from the caller. */
async function act(change: (viewer: Viewer) => Promise<changes.ChangeResult>) {
  try {
    const viewer = await getViewer();
    if (!viewer) return { outcome: "refused" } as const;
    const result = await change(viewer);
    // The page shows the new state, also after someone else got there first.
    if (result.outcome !== "invalid") refresh();
    return result;
  } catch (error) {
    console.error(error);
    return { outcome: "failed" } as const;
  }
}

export async function startStep(stepId: string) {
  return act((viewer) => changes.startStep(viewer, stepId));
}

export async function markStepDone(stepId: string) {
  return act((viewer) => changes.markStepDone(viewer, stepId));
}

export async function sendStep(stepId: string, note: string, link: string) {
  return act((viewer) => changes.sendStep(viewer, stepId, { note, link }));
}

export async function reviewSubmission(submissionId: string, decision: string, comment: string) {
  return act((viewer) => changes.reviewSubmission(viewer, submissionId, { decision, comment }));
}
