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

export type PathStep = {
  id: string;
  title: string;
  description: string;
  dueDate: DateString;
  status: StepStatus;
  skill?: string;
  /** The mentor's comment on a step they sent back. */
  returned?: MentorComment;
  isOverdue: boolean;
  isCurrent: boolean;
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

export type TrackStep = {
  id: string;
  title: string;
  done: boolean;
  link?: string;
  notes?: string;
  targetDate?: DateString;
  skill?: string;
};

export type Track = {
  id: string;
  name: string;
  goal: string;
  isPublic: boolean;
  steps: TrackStep[];
  progress: { done: number; total: number };
  /** Missing when every step is done. */
  nextStep?: TrackStep;
};

export type TraineeDashboard = {
  today: DateString;
  traineeName: string;
  mentorName: string;
  path: {
    title: string;
    weeks: number;
    steps: PathStep[];
  };
  skillGaps: SkillRating[];
  nextCheckIn?: DateString;
  latestFeedback?: Feedback;
  tracks: Track[];
};
