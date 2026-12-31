// What the browser and the server share about changing a step.

export const maxLengths = { note: 2000, link: 500, comment: 2000 };

export type FieldError = "empty" | "badLink" | "tooLong" | "commentMissing";

export type ChangeResult =
  | { outcome: "ok" }
  /** Not allowed, not there, or no longer in the right status: all look the same. */
  | { outcome: "refused" }
  /** Told only to a mentor who could have answered: someone else did first. */
  | { outcome: "answered" }
  /** The same mentor had already given the other answer. */
  | { outcome: "answeredByYou" }
  | { outcome: "invalid"; errors: Partial<Record<"note" | "link" | "comment" | "form", FieldError>> };
