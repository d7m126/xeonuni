// Invented data only, until login and the database exist.
// Dates are day offsets from today (negative is in the past), so the sample never goes stale.
import type { Locale } from "@/i18n/routing";
import type { PathKindAndState, SkillLevel, StepStatus } from "./types";

type Text = Record<Locale, string>;

type SampleSkill = {
  id: string;
  name: Text;
  requiredLevel: SkillLevel;
  mentorRating: SkillLevel;
  selfRating: SkillLevel;
};

export type SampleStep = {
  id: string;
  title: Text;
  description?: Text;
  dueInDays?: number;
  status: StepStatus;
  link?: string;
  notes?: Text;
  skillId?: string;
  returned?: { comment: Text; inDays: number };
  hint?: { text: Text; authorName: Text };
};

type SampleFeedback = {
  comment: Text;
  inDays: number;
  /** A step of the main path; missing for a general comment. */
  stepId?: string;
};

export type SamplePath = PathKindAndState & {
  id: string;
  title: Text;
  goal?: Text;
  startsInDays?: number;
  bigSteps: { id: string; title: Text; steps: SampleStep[] }[];
};

const mentorName: Text = { en: "Khalid Nasser", ar: "خالد ناصر" };

export const sampleData: {
  traineeName: Text;
  mentorName: Text;
  path: SamplePath;
  skills: SampleSkill[];
  feedback: SampleFeedback[];
  tracks: SamplePath[];
} = {
  traineeName: { en: "Omar Salem", ar: "عمر سالم" },
  mentorName,
  path: {
    id: "company",
    kind: "company",
    state: "official",
    title: { en: "Junior web developer", ar: "مطوّر ويب مبتدئ" },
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
              text: {
                en: "Start with the required fields, then show each mistake next to its field.",
                ar: "ابدأ بالحقول المطلوبة، ثم أظهر كل خطأ بجانب حقله.",
              },
              authorName: mentorName,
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
              comment: {
                en: "Good start. The menu still cannot be opened with the keyboard. Please fix it and send it again.",
                ar: "بداية جيدة. ما زال فتح القائمة بلوحة المفاتيح غير ممكن. أصلح ذلك ثم أرسل العمل مرة أخرى.",
              },
              inDays: -1,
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
  skills: [
    {
      id: "git",
      name: { en: "Git", ar: "نظام Git" },
      requiredLevel: 3,
      mentorRating: 3,
      selfRating: 3,
    },
    {
      id: "css",
      name: { en: "HTML and CSS", ar: "لغتا HTML وCSS" },
      requiredLevel: 3,
      mentorRating: 2,
      selfRating: 2,
    },
    {
      id: "typescript",
      name: { en: "TypeScript", ar: "لغة TypeScript" },
      requiredLevel: 2,
      mentorRating: 1,
      selfRating: 2,
    },
    {
      id: "accessibility",
      name: { en: "Accessibility", ar: "سهولة الوصول" },
      requiredLevel: 3,
      mentorRating: 1,
      selfRating: 2,
    },
    {
      id: "communication",
      name: { en: "Team communication", ar: "التواصل مع الفريق" },
      requiredLevel: 2,
      mentorRating: 3,
      selfRating: 2,
    },
  ],
  feedback: [
    {
      comment: {
        en: "Your commit messages are clear and easy to follow.",
        ar: "رسائل الحفظ التي كتبتها واضحة ويسهل تتبّعها.",
      },
      inDays: -27,
      stepId: "git",
    },
    {
      comment: {
        en: "You ask good questions in our meetings. Keep it up.",
        ar: "تطرح أسئلة جيدة في لقاءاتنا. استمر على ذلك.",
      },
      inDays: -6,
    },
  ],
  tracks: [
    {
      id: "design",
      kind: "self_learning",
      state: "official",
      title: { en: "Interface design basics", ar: "أساسيات تصميم الواجهات" },
      goal: {
        en: "Design a simple screen before building it.",
        ar: "أن أصمم شاشة بسيطة قبل برمجتها.",
      },
      startsInDays: -14,
      bigSteps: [
        {
          id: "basics",
          title: { en: "Learn the basics", ar: "تعلّم الأساسيات" },
          steps: [
            {
              id: "color",
              title: { en: "Learn about color and contrast", ar: "التعرّف على الألوان والتباين" },
              status: "done",
              skillId: "accessibility",
            },
            {
              id: "layout",
              title: { en: "Study page layout", ar: "دراسة تخطيط الصفحات" },
              status: "waiting_review",
              link: "https://example.com/layout",
            },
          ],
        },
        {
          id: "practice-design",
          title: { en: "Try it out", ar: "التطبيق العملي" },
          steps: [
            {
              id: "sketch",
              title: { en: "Sketch three screens", ar: "رسم ثلاث شاشات أولية" },
              status: "todo",
              notes: {
                en: "Start with the phone size.",
                ar: "ابدأ بمقاس الهاتف.",
              },
              dueInDays: 7,
            },
            {
              id: "review",
              title: { en: "Ask a colleague for an opinion", ar: "طلب رأي أحد الزملاء" },
              status: "todo",
            },
          ],
        },
      ],
    },
    {
      id: "speaking",
      kind: "self_learning",
      state: "private",
      title: { en: "Speaking with confidence", ar: "التحدث بثقة" },
      goal: {
        en: "Present my work without reading from notes.",
        ar: "أن أعرض عملي دون القراءة من الأوراق.",
      },
      bigSteps: [
        {
          id: "prepare",
          title: { en: "Prepare", ar: "التحضير" },
          steps: [
            {
              id: "outline",
              title: { en: "Write a short talk outline", ar: "كتابة مخطط لحديث قصير" },
              status: "done",
              skillId: "communication",
            },
            {
              id: "practice",
              title: { en: "Practice and record myself", ar: "التدرّب وتسجيل حديثي" },
              status: "todo",
              dueInDays: 10,
              skillId: "communication",
            },
          ],
        },
        {
          id: "present-talk",
          title: { en: "Give the talk", ar: "تقديم الحديث" },
          steps: [
            {
              id: "present",
              title: { en: "Give a five-minute talk", ar: "تقديم حديث مدته خمس دقائق" },
              status: "todo",
              dueInDays: 30,
            },
          ],
        },
      ],
    },
    {
      id: "terminal",
      kind: "self_learning",
      state: "shared",
      title: { en: "Command line basics", ar: "أساسيات سطر الأوامر" },
      goal: {
        en: "Do my daily tasks from the command line.",
        ar: "أن أنجز مهامي اليومية من سطر الأوامر.",
      },
      bigSteps: [
        {
          id: "files-search",
          title: { en: "Files and search", ar: "الملفات والبحث" },
          steps: [
            {
              id: "files",
              title: { en: "Move around files and folders", ar: "التنقل بين الملفات والمجلدات" },
              status: "done",
              link: "https://example.com/terminal",
            },
            {
              id: "search",
              title: { en: "Search inside files", ar: "البحث داخل الملفات" },
              status: "done",
            },
          ],
        },
        {
          id: "project-scripts",
          title: { en: "Project scripts", ar: "أوامر المشروع" },
          steps: [
            {
              id: "scripts",
              title: { en: "Run project scripts", ar: "تشغيل أوامر المشروع" },
              status: "done",
            },
          ],
        },
      ],
    },
    {
      id: "testing-habits",
      kind: "self_learning",
      state: "waiting_approval",
      title: { en: "Good testing habits", ar: "عادات الاختبار الجيدة" },
      goal: {
        en: "Test my work before I ask for a review.",
        ar: "أن أختبر عملي قبل أن أطلب مراجعته.",
      },
      bigSteps: [
        {
          id: "plan",
          title: { en: "Plan the tests", ar: "التخطيط للاختبار" },
          steps: [
            {
              id: "read",
              title: { en: "Read about kinds of tests", ar: "القراءة عن أنواع الاختبارات" },
              status: "todo",
            },
            {
              id: "checklist",
              title: { en: "Write a testing checklist", ar: "إعداد قائمة تحقق للاختبار" },
              status: "todo",
              dueInDays: 12,
            },
          ],
        },
        {
          id: "use",
          title: { en: "Use the plan", ar: "تطبيق الخطة" },
          steps: [
            {
              id: "apply",
              title: { en: "Apply the checklist to one page", ar: "تطبيق القائمة على إحدى الصفحات" },
              status: "todo",
              dueInDays: 20,
              skillId: "accessibility",
            },
          ],
        },
      ],
    },
  ],
};
