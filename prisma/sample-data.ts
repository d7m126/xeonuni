// Invented data only, loaded by `npm run db:seed`.
// Dates are day offsets from today (negative is in the past), so seeding again freshens them.
// Roles, skills, names and company paths are in both languages. What a person typed (tracks,
// hints, comments) is in one language only, mixed on purpose.
import type { PathKindAndState, SkillLevel, StepStatus } from "../src/lib/dashboard/types";
import type { Role } from "../src/generated/prisma/enums";

export type Text = { en?: string; ar?: string };

type SeedStep = {
  id: string;
  title: Text;
  description?: Text;
  dueInDays?: number;
  status: StepStatus;
  link?: string;
  notes?: string;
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
  id: "junior-web-developer",
  name: { en: "Junior web developer", ar: "مطوّر ويب مبتدئ" },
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

export const skills: { id: string; name: Text; requiredLevel: SkillLevel }[] = [
  { id: "git", name: { en: "Git", ar: "نظام Git" }, requiredLevel: 3 },
  { id: "css", name: { en: "HTML and CSS", ar: "لغتا HTML وCSS" }, requiredLevel: 3 },
  { id: "typescript", name: { en: "TypeScript", ar: "لغة TypeScript" }, requiredLevel: 2 },
  { id: "accessibility", name: { en: "Accessibility", ar: "سهولة الوصول" }, requiredLevel: 3 },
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
    inDays: -27,
    stepId: "git",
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

export const paths: SeedPath[] = [
  {
    id: "company",
    traineeId: "omar",
    kind: "company",
    state: "official",
    title: jobRole.name,
    goal: {
      en: "Build a complete web page and present it on your own.",
      ar: "بناء صفحة ويب كاملة وعرضها دون مساعدة.",
    },
    startsInDays: -56,
    // In due date order.
    bigSteps: [
      {
        id: "get-ready",
        title: { en: "Get ready", ar: "الاستعداد" },
        steps: [
          {
            id: "setup",
            title: { en: "Set up your work tools", ar: "إعداد أدوات العمل" },
            description: {
              en: "Install the editor and Git, then run the training project on your computer.",
              ar: "ثبّت المحرر ونظام Git، ثم شغّل مشروع التدريب على جهازك.",
            },
            dueInDays: -49,
            status: "done",
          },
          {
            id: "git",
            title: { en: "Work with Git", ar: "العمل باستخدام Git" },
            description: {
              en: "Create a branch, commit your changes and open a pull request.",
              ar: "أنشئ فرعًا، واحفظ تغييراتك فيه، ثم افتح طلب دمج.",
            },
            dueInDays: -28,
            status: "done",
            skillId: "git",
          },
        ],
      },
      {
        id: "web-pages",
        title: { en: "Build web pages", ar: "بناء صفحات الويب" },
        steps: [
          {
            id: "page",
            title: { en: "Build a responsive page", ar: "بناء صفحة متجاوبة" },
            description: {
              en: "Build a page that works well on both phones and computers.",
              ar: "ابنِ صفحة تعمل جيدًا على الهواتف وأجهزة الحاسوب.",
            },
            dueInDays: -10,
            status: "waiting_review",
            skillId: "css",
          },
          {
            id: "form",
            title: { en: "Add a form with validation", ar: "إضافة نموذج مع التحقق من المدخلات" },
            description: {
              en: "Build a contact form that explains each mistake clearly.",
              ar: "ابنِ نموذج تواصل يوضّح كل خطأ بعبارة مفهومة.",
            },
            dueInDays: -3,
            status: "in_progress",
            skillId: "typescript",
            hint: {
              text: "Start with the required fields, then show each mistake next to its field.",
              authorId: "khalid",
            },
          },
          {
            id: "accessibility",
            title: { en: "Check accessibility", ar: "فحص سهولة الوصول" },
            description: {
              en: "Make sure every part of your page can be used with a keyboard.",
              ar: "تأكد من إمكانية استخدام كل جزء في صفحتك بلوحة المفاتيح.",
            },
            dueInDays: 4,
            status: "in_progress",
            skillId: "accessibility",
            returned: {
              comment:
                "Good start. The menu still cannot be opened with the keyboard. Please fix it and send it again.",
              inDays: -1,
              reviewerId: "khalid",
            },
          },
        ],
      },
      {
        id: "data-tests",
        title: { en: "Data and tests", ar: "البيانات والاختبارات" },
        steps: [
          {
            id: "api",
            title: { en: "Show data from an API", ar: "عرض بيانات من واجهة برمجية" },
            description: {
              en: "Fetch a list and handle the loading, empty and error states.",
              ar: "اجلب قائمة وتعامل مع حالات التحميل والقائمة الفارغة والخطأ.",
            },
            dueInDays: 14,
            status: "todo",
            skillId: "typescript",
          },
          {
            id: "testing",
            title: { en: "Write your first tests", ar: "كتابة اختباراتك الأولى" },
            description: {
              en: "Test the main things a visitor does on your pages.",
              ar: "اختبر أهم ما يفعله الزائر في صفحاتك.",
            },
            dueInDays: 24,
            status: "todo",
          },
        ],
      },
      {
        id: "final-project",
        title: { en: "Final project", ar: "المشروع النهائي" },
        steps: [
          {
            id: "project",
            title: { en: "Present your final project", ar: "عرض مشروعك النهائي" },
            description: {
              en: "Show your work to the team and explain the choices you made.",
              ar: "اعرض عملك على الفريق واشرح القرارات التي اتخذتها.",
            },
            dueInDays: 35,
            status: "todo",
          },
        ],
      },
    ],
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
