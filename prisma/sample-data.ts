// Sample data, loaded by `npm run db:seed`. Omar's company path, its goal and the job role come
// from the 26-week roadmap (its content is in roadmap.ts). Everything else is invented, including
// all people, dates, progress, ratings, hints and comments.
// Dates are day offsets from today (negative is in the past), so seeding again freshens them.
// Roles, skills, names and company paths are in both languages. What a person typed (tracks,
// hints, comments) is in one language only, mixed on purpose.
import type { PathKindAndState, SkillLevel, StepStatus } from "../src/lib/dashboard/types";
import type { Role } from "../src/generated/prisma/enums";
import { months, weekDescription } from "./roadmap";

export type Text = { en?: string; ar?: string };

type SeedStep = {
  id: string;
  title: Text;
  description?: Text;
  dueInDays?: number;
  status: StepStatus;
  link?: string;
  notes?: string;
  /** True unless said otherwise. */
  needsApproval?: boolean;
  skillId?: string;
  hint?: { text: string; authorId: string };
  returned?: { comment: string; inDays: number; reviewerId: string };
};

type SeedPath = PathKindAndState & {
  id: string;
  traineeId: string;
  title: Text;
  goal?: Text;
  startsInDays?: number;
  bigSteps: { id: string; title: Text; steps: SeedStep[] }[];
};

export const jobRole = {
  id: "junior-full-stack-developer",
  name: { en: "Junior full-stack developer", ar: "مطوّر ويب شامل (Full-Stack) مبتدئ" },
};

export const people: { id: string; name: Text; role: Role; jobRoleId?: string }[] = [
  { id: "omar", name: { en: "Omar Salem", ar: "عمر سالم" }, role: "trainee", jobRoleId: jobRole.id },
  { id: "lina", name: { en: "Lina Hassan", ar: "لينا حسن" }, role: "trainee", jobRoleId: jobRole.id },
  { id: "khalid", name: { en: "Khalid Nasser", ar: "خالد ناصر" }, role: "mentor" },
  { id: "sara", name: { en: "Sara Ali", ar: "سارة علي" }, role: "mentor" },
  { id: "noura", name: { en: "Noura Fahad", ar: "نورة فهد" }, role: "admin" },
];

export const mentorAssignments = [
  { mentorId: "khalid", traineeId: "omar" },
  { mentorId: "sara", traineeId: "omar" },
  { mentorId: "sara", traineeId: "lina" },
];

// In the order the roadmap teaches them.
export const skills: { id: string; name: Text; requiredLevel: SkillLevel }[] = [
  { id: "git", name: { en: "Git", ar: "نظام Git" }, requiredLevel: 3 },
  { id: "css", name: { en: "HTML and CSS", ar: "لغتا HTML وCSS" }, requiredLevel: 3 },
  { id: "accessibility", name: { en: "Accessibility", ar: "سهولة الوصول" }, requiredLevel: 3 },
  { id: "javascript", name: { en: "JavaScript", ar: "لغة JavaScript" }, requiredLevel: 3 },
  { id: "testing", name: { en: "Testing", ar: "الاختبار" }, requiredLevel: 2 },
  { id: "typescript", name: { en: "TypeScript", ar: "لغة TypeScript" }, requiredLevel: 2 },
  { id: "react", name: { en: "React", ar: "مكتبة React" }, requiredLevel: 2 },
  { id: "node", name: { en: "Node.js and Express", ar: "بيئة Node.js وإطار Express" }, requiredLevel: 2 },
  {
    id: "postgresql",
    name: { en: "PostgreSQL and SQL", ar: "قاعدة بيانات PostgreSQL ولغة SQL" },
    requiredLevel: 2,
  },
  { id: "communication", name: { en: "Team communication", ar: "التواصل مع الفريق" }, requiredLevel: 2 },
];

/** A skill's newest rating by each rater is the one that counts. */
export const ratings: {
  traineeId: string;
  skillId: string;
  raterId: string;
  level: SkillLevel;
  inDays: number;
}[] = [
  { traineeId: "omar", skillId: "git", raterId: "omar", level: 3, inDays: -20 },
  { traineeId: "omar", skillId: "git", raterId: "khalid", level: 3, inDays: -14 },
  { traineeId: "omar", skillId: "css", raterId: "omar", level: 2, inDays: -20 },
  { traineeId: "omar", skillId: "css", raterId: "khalid", level: 1, inDays: -50 },
  { traineeId: "omar", skillId: "css", raterId: "khalid", level: 2, inDays: -14 },
  { traineeId: "omar", skillId: "javascript", raterId: "omar", level: 2, inDays: -20 },
  { traineeId: "omar", skillId: "javascript", raterId: "khalid", level: 3, inDays: -14 },
  { traineeId: "omar", skillId: "typescript", raterId: "omar", level: 2, inDays: -20 },
  { traineeId: "omar", skillId: "typescript", raterId: "khalid", level: 1, inDays: -14 },
  { traineeId: "omar", skillId: "accessibility", raterId: "omar", level: 2, inDays: -20 },
  { traineeId: "omar", skillId: "accessibility", raterId: "khalid", level: 1, inDays: -14 },
  { traineeId: "omar", skillId: "communication", raterId: "omar", level: 2, inDays: -20 },
  { traineeId: "omar", skillId: "communication", raterId: "khalid", level: 3, inDays: -14 },
  // Newer than Omar's and at other levels, so a query that forgets the trainee shows.
  // Her other skills stay unrated.
  { traineeId: "lina", skillId: "css", raterId: "lina", level: 1, inDays: -2 },
  { traineeId: "lina", skillId: "css", raterId: "sara", level: 3, inDays: -2 },
];

export const feedback: {
  traineeId: string;
  authorId: string;
  comment: string;
  inDays: number;
  stepId?: string;
}[] = [
  {
    traineeId: "omar",
    authorId: "khalid",
    comment: "رسائل الحفظ التي كتبتها واضحة ويسهل تتبّعها.",
    inDays: -64,
    stepId: "week-1",
  },
  {
    traineeId: "omar",
    authorId: "sara",
    comment: "تطرح أسئلة جيدة في لقاءاتنا. استمر على ذلك.",
    inDays: -6,
  },
  // Newer than any comment to Omar, for the same reason.
  {
    traineeId: "lina",
    authorId: "sara",
    comment: "Welcome to the team. Your first questions were very clear.",
    inDays: 0,
  },
];

// Omar's progress through the roadmap, by week number. Weeks 1 to 8 are done; the rest not
// named here are still to do.
const omarProgress: Record<number, Pick<SeedStep, "status" | "hint" | "returned" | "needsApproval">> = {
  9: { status: "waiting_review" },
  10: {
    status: "in_progress",
    hint: {
      text: "Write the RequestStatus union type first, then let the compiler show you which status changes you have missed.",
      authorId: "khalid",
    },
  },
  11: {
    status: "in_progress",
    returned: {
      comment:
        "The components are well split, but React still warns about missing keys in RequestList, so please fix that and send it again.",
      inDays: -1,
      reviewerId: "khalid",
    },
  },
  // Doesn't need approval, so Omar marks it as done himself.
  12: { status: "todo", needsApproval: false },
};

let weekNumber = 0;
const roadmapBigSteps: SeedPath["bigSteps"] = months.map((month, monthIndex) => ({
  id: `month-${monthIndex + 1}`,
  title: month.title,
  steps: month.weeks.map((week) => {
    const n = ++weekNumber;
    return {
      id: `week-${n}`,
      title: week.title,
      description: weekDescription(week),
      dueInDays: 7 * n - 73,
      link: week.link,
      skillId: week.skillId,
      ...(omarProgress[n] ?? { status: n <= 8 ? "done" : "todo" }),
    };
  }),
}));

export const paths: SeedPath[] = [
  {
    id: "company",
    traineeId: "omar",
    kind: "company",
    state: "official",
    title: jobRole.name,
    goal: {
      en: "Be able to implement a small, well-scoped full-stack feature independently, use version control and testing appropriately, explain tradeoffs, and work safely in a supervised development workflow.",
      ar: "أن أكون قادرًا على التنفيذ المستقل لميزة متكاملة صغيرة محددة النطاق تشمل الواجهة والخادم، واستخدام إدارة الإصدارات والاختبار على النحو المناسب، وشرح المفاضلات، والعمل بأمان ضمن سير تطوير خاضع للإشراف.",
    },
    startsInDays: -73,
    // In due date order.
    bigSteps: roadmapBigSteps,
  },
  {
    id: "design",
    traineeId: "omar",
    kind: "self_learning",
    state: "official",
    title: { en: "Interface design basics" },
    goal: { en: "Design a simple screen before building it." },
    startsInDays: -14,
    bigSteps: [
      {
        id: "basics",
        title: { en: "Learn the basics" },
        steps: [
          {
            id: "color",
            title: { en: "Learn about color and contrast" },
            status: "done",
            skillId: "accessibility",
          },
          {
            id: "layout",
            title: { en: "Study page layout" },
            status: "waiting_review",
            link: "https://example.com/layout",
          },
        ],
      },
      {
        id: "practice-design",
        title: { en: "Try it out" },
        steps: [
          {
            id: "sketch",
            title: { en: "Sketch three screens" },
            status: "todo",
            notes: "Start with the phone size.",
            dueInDays: 7,
          },
          { id: "review", title: { en: "Ask a colleague for an opinion" }, status: "todo" },
        ],
      },
    ],
  },
  {
    id: "speaking",
    traineeId: "omar",
    kind: "self_learning",
    state: "private",
    title: { ar: "التحدث بثقة" },
    goal: { ar: "أن أعرض عملي دون القراءة من الأوراق." },
    bigSteps: [
      {
        id: "prepare",
        title: { ar: "التحضير" },
        steps: [
          {
            id: "outline",
            title: { ar: "كتابة مخطط لحديث قصير" },
            status: "done",
            skillId: "communication",
          },
          {
            id: "practice",
            title: { ar: "التدرّب وتسجيل حديثي" },
            status: "todo",
            dueInDays: 10,
            skillId: "communication",
          },
        ],
      },
      {
        id: "present-talk",
        title: { ar: "تقديم الحديث" },
        steps: [
          { id: "present", title: { ar: "تقديم حديث مدته خمس دقائق" }, status: "todo", dueInDays: 30 },
        ],
      },
    ],
  },
  {
    id: "terminal",
    traineeId: "omar",
    kind: "self_learning",
    state: "shared",
    title: { en: "Command line basics" },
    goal: { en: "Do my daily tasks from the command line." },
    bigSteps: [
      {
        id: "files-search",
        title: { en: "Files and search" },
        steps: [
          {
            id: "files",
            title: { en: "Move around files and folders" },
            status: "done",
            link: "https://example.com/terminal",
          },
          { id: "search", title: { en: "Search inside files" }, status: "done" },
        ],
      },
      {
        id: "project-scripts",
        title: { en: "Project scripts" },
        steps: [{ id: "scripts", title: { en: "Run project scripts" }, status: "done" }],
      },
    ],
  },
  {
    id: "testing-habits",
    traineeId: "omar",
    kind: "self_learning",
    state: "waiting_approval",
    title: { ar: "عادات الاختبار الجيدة" },
    goal: { ar: "أن أختبر عملي قبل أن أطلب مراجعته." },
    bigSteps: [
      {
        id: "plan",
        title: { ar: "التخطيط للاختبار" },
        steps: [
          { id: "read", title: { ar: "القراءة عن أنواع الاختبارات" }, status: "todo" },
          {
            id: "checklist",
            title: { ar: "إعداد قائمة تحقق للاختبار" },
            status: "todo",
            dueInDays: 12,
          },
        ],
      },
      {
        id: "use",
        title: { ar: "تطبيق الخطة" },
        steps: [
          {
            id: "apply",
            title: { ar: "تطبيق القائمة على إحدى الصفحات" },
            status: "todo",
            dueInDays: 20,
            skillId: "accessibility",
          },
        ],
      },
    ],
  },
  // A second trainee: none of this may ever appear on Omar's pages.
  {
    id: "lina-company",
    traineeId: "lina",
    kind: "company",
    state: "official",
    title: jobRole.name,
    goal: { en: "Learn how the team works.", ar: "التعرّف على طريقة عمل الفريق." },
    startsInDays: -7,
    bigSteps: [
      {
        id: "lina-welcome",
        title: { en: "Meet the team", ar: "التعرّف على الفريق" },
        steps: [
          {
            id: "lina-meet",
            title: { en: "Meet your colleagues", ar: "التعرّف على زملائك" },
            dueInDays: 3,
            status: "in_progress",
            returned: {
              comment: "أضيفي أسماء الزملاء الذين قابلتهم ثم أرسلي العمل مرة أخرى.",
              inDays: 0,
              reviewerId: "sara",
            },
          },
        ],
      },
    ],
  },
  {
    id: "lina-photography",
    traineeId: "lina",
    kind: "self_learning",
    state: "private",
    title: { ar: "أساسيات التصوير" },
    bigSteps: [
      {
        id: "lina-light",
        title: { ar: "الإضاءة" },
        steps: [{ id: "lina-window", title: { ar: "التصوير بضوء النافذة" }, status: "todo" }],
      },
    ],
  },
];
