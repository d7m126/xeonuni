// Plain view data for the trainee dashboard: all text is already in one language.

/** A calendar date as "YYYY-MM-DD". */
export type DateString = string;

export type StepStatus = "todo" | "in_progress" | "waiting_review" | "done";

/** A skill level, from 1 to 5. */
export type SkillLevel = 1 | 2 | 3 | 4 | 5;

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
  isOverdue: boolean;
  isCurrent: boolean;
};

export type PathView = PathKindAndState & {
  id: string;
  title: string;
  goal?: string;
  weeks?: number;
  steps: PathStep[];
  progress: { done: number; total: number };
};

export type SkillRating = {
  id: string;
  name: string;
  requiredLevel: SkillLevel;
  mentorRating: SkillLevel;
  selfRating: SkillLevel;
};

export type Feedback = MentorComment & {
  mentorName: string;
  stepTitle?: string;
};

export type TraineeDashboard = {
  today: DateString;
  traineeName: string;
  mentorName: string;
  path: PathView;
  skillGaps: SkillRating[];
  nextCheckIn?: DateString;
  latestFeedback?: Feedback;
  tracks: PathView[];
};
