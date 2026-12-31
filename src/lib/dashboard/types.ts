// Plain view data for the trainee dashboard: all text is already in one language.

/** A calendar date as "YYYY-MM-DD". */
export type DateString = string;

export type StepStatus = "todo" | "in_progress" | "waiting_review" | "done";

/** A skill level, from 1 (low) to 3 (high). */
export type SkillLevel = 1 | 2 | 3;

export type MentorComment = {
  comment: string;
  date: DateString;
};

export type PathState = "private" | "shared" | "waiting_approval" | "official";

/** Who controls a path (the company path, a shared plan or the trainee's own track) and its state. */
export type PathKindAndState =
  | { kind: "company"; state: "official" }
  | { kind: "shared_plan"; state: "waiting_approval" | "official" }
  | { kind: "self_learning"; state: PathState };

export type PathKind = PathKindAndState["kind"];

export type PathStep = {
  id: string;
  title: string;
  description?: string;
  /** Before a path is official this is only the trainee's own aim. */
  dueDate?: DateString;
  status: StepStatus;
  link?: string;
  notes?: string;
  skill?: string;
  /** The mentor's comment on a step they sent back. */
  returned?: MentorComment;
  /** This and the three below are only given on an official path. */
  needsApproval?: boolean;
  /** The latest thing sent for review. */
  submission?: { id: string; note?: string; link?: string; date: DateString };
  /** The approval of that submission. */
  approval?: { comment?: string; date: DateString; mentorName: string };
  /** When the trainee marked it done. */
  completed?: DateString;
  /** Written by the mentor or the admin. */
  hint?: { text: string; authorName: string };
  isOverdue: boolean;
  isCurrent: boolean;
};

export type BigStep = {
  id: string;
  title: string;
  steps: PathStep[];
  status: StepStatus;
  progress: { done: number; total: number };
  /** Whether it holds the path's current step. */
  isCurrent: boolean;
  startDate?: DateString;
  endDate?: DateString;
};

export type PathView = PathKindAndState & {
  id: string;
  title: string;
  goal?: string;
  startDate?: DateString;
  bigSteps: BigStep[];
  /** Every step of every big step, in path order. */
  steps: PathStep[];
  progress: { done: number; total: number };
};

export type SkillRating = {
  id: string;
  name: string;
  requiredLevel: SkillLevel;
  mentorRating: SkillLevel;
  /** Missing until the trainee rates themselves. */
  selfRating?: SkillLevel;
};

export type Feedback = MentorComment & {
  mentorName: string;
};

/** The names of those besides the trainee who can read their dashboard. */
export type Viewers = { mentors: string[]; admins: string[] };

export type TraineeDashboard = {
  today: DateString;
  traineeName: string;
  /** Missing until someone sets one. */
  path?: PathView;
  skillGaps: SkillRating[];
  latestFeedback?: Feedback;
  tracks: PathView[];
  /** Only on the trainee's own dashboard. */
  viewers?: Viewers;
};

/** One trainee in a mentor's or the admin's list. */
export type TraineeSummary = {
  id: string;
  name: string;
  path?: { title: string; progress: { done: number; total: number } };
  /** How many of their steps wait for a mentor. */
  waiting?: number;
};
