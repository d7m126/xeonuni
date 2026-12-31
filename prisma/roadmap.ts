// The 26-week full-stack roadmap: its content only. Dates and progress are in sample-data.ts.

type Text = { en: string; ar: string };

type Week = {
  title: Text;
  topics: Text[];
  task: Text;
  done: Text;
  /** The month's acceptance checklist, on its last week. */
  gate?: Text[];
  finalGates?: Text[];
  link?: string;
  skillId?: string;
};

const t = (en: string, ar: string): Text => ({ en, ar });

const headings = {
  topics: t("Topics:", "الموضوعات:"),
  task: t("Practical task:", "المهمة العملية:"),
  done: t("Definition of done:", "معيار الإنجاز:"),
  gate: t("Monthly acceptance checklist:", "قائمة القبول الشهرية:"),
  finalGates: t("Final quality gates:", "بوابات الجودة النهائية:"),
};

/** A week as a step's description: plain text, one line per item. */
export function weekDescription(week: Week): Text {
  const compose = (language: keyof Text) => {
    const list = (heading: Text, items: Text[]) =>
      [heading[language], ...items.map((item) => `• ${item[language]}`)].join("\n");
    return [
      list(headings.topics, week.topics),
      `${headings.task[language]}\n${week.task[language]}`,
      `${headings.done[language]}\n${week.done[language]}`,
      ...(week.gate ? [list(headings.gate, week.gate)] : []),
      ...(week.finalGates ? [list(headings.finalGates, week.finalGates)] : []),
    ].join("\n\n");
  };
  // The mark keeps the brackets of names like map() on the right side inside Arabic text.
  return { en: compose("en"), ar: compose("ar").replaceAll("()", "()\u200E") };
}

const docs = {
  cssLayout: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/CSS_layout",
  javascript: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide",
  accessibility: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Accessibility",
  typescript: "https://www.typescriptlang.org/docs/handbook/",
  react: "https://react.dev/learn/typescript",
  tailwind: "https://tailwindcss.com/docs/installation/using-vite",
  express: "https://expressjs.com/en/starter/installing.html",
  postgresql: "https://www.postgresql.org/docs/current/tutorial-sql.html",
  nodePostgres: "https://node-postgres.com/features/queries",
  vitest: "https://vitest.dev/guide/",
  supertest: "https://github.com/ladjs/supertest",
  supabase: "https://supabase.com/docs/guides/auth/jwts",
  playwright: "https://playwright.dev/docs/intro",
};

export const months: { title: Text; weeks: Week[] }[] = [
  {
    title: t("CSS Layout & Responsive Design", "تخطيط الصفحات بلغة CSS والتصميم المتجاوب"),
    weeks: [
      {
        title: t("Week 1: CSS Flexbox", "الأسبوع 1: التخطيط باستخدام Flexbox"),
        topics: [
          t(
            "Main/cross axes, flex direction, wrapping, alignment, gap, and flexible sizing.",
            "المحوران الرئيسي والمتعامد، واتجاه العناصر، والتفافها، ومحاذاتها، والمسافات بينها، والأحجام المرنة.",
          ),
          t(
            "Box model, box-sizing, spacing, and CSS debugging with browser DevTools.",
            "نموذج الصندوق، وخاصية box-sizing، والتباعد، وتتبّع أخطاء CSS بأدوات المطوّر في المتصفح.",
          ),
          t(
            "Git basics: branches, commits, pushing, and a pull request.",
            "أساسيات Git: الفروع، وحفظ التغييرات، ورفعها، وطلب الدمج.",
          ),
        ],
        task: t(
          "Create a responsive navigation bar, button group, employee profile strip, and six request cards using Flexbox. Commit the work to a new repository.",
          "أنشئ باستخدام Flexbox شريط تنقّل متجاوبًا، ومجموعة أزرار، وشريطًا لملف الموظف، وست بطاقات طلبات. احفظ العمل في مستودع جديد.",
        ),
        done: t(
          "Cards wrap without clipping; alignment is correct at narrow widths; a reviewer can identify at least three uses of Flexbox.",
          "تلتف البطاقات دون أن يُقتطع منها شيء؛ والمحاذاة صحيحة على الشاشات الضيقة؛ ويستطيع المراجِع تحديد ثلاثة استخدامات على الأقل لتقنية Flexbox.",
        ),
        link: docs.cssLayout,
        skillId: "css",
      },
      {
        title: t("Week 2: CSS Grid", "الأسبوع 2: التخطيط باستخدام CSS Grid"),
        topics: [
          t(
            "Grid tracks, fr units, repeat(), minmax(), auto-fit/auto-fill, and gap.",
            "مسارات الشبكة، ووحدات fr، والدالتان repeat() وminmax()، والقيمتان auto-fit/auto-fill، والمسافات عبر gap.",
          ),
          t(
            "Grid placement and combining Grid with nested Flexbox.",
            "وضع العناصر في الشبكة، والجمع بين Grid وتخطيطات Flexbox المتداخلة.",
          ),
          t(
            "Readable, reusable class names and basic CSS file organization.",
            "أسماء أصناف واضحة وقابلة لإعادة الاستخدام، وتنظيم أساسي لملفات CSS.",
          ),
        ],
        task: t(
          "Build the portal dashboard with sidebar, header, four summary tiles, and a request-preview section using Grid.",
          "ابنِ باستخدام Grid لوحة معلومات البوابة بشريط جانبي، وترويسة، وأربع بطاقات ملخّص، وقسم لمعاينة الطلبات.",
        ),
        done: t(
          "Dashboard changes from one-column to multi-column layouts; no absolute positioning is used to build the main layout.",
          "تنتقل لوحة المعلومات من تخطيط بعمود واحد إلى تخطيط بعدة أعمدة؛ ولا يُستخدم التموضع المطلق في بناء التخطيط الرئيسي.",
        ),
        link: docs.cssLayout,
        skillId: "css",
      },
      {
        title: t(
          "Week 3: Responsive Design & Accessibility",
          "الأسبوع 3: التصميم المتجاوب وسهولة الوصول",
        ),
        topics: [
          t(
            "Mobile-first CSS, media queries, fluid widths, rem units, and responsive images.",
            "أسلوب الهاتف أولًا في CSS، واستعلامات الوسائط، وعرض العناصر المرن، ووحدات rem، والصور المتجاوبة.",
          ),
          t(
            "Semantic HTML, form labels, keyboard navigation, focus states, contrast, and basic accessibility checks.",
            "عناصر HTML الدلالية، وتسميات حقول النماذج، والتنقّل بلوحة المفاتيح، وحالات التركيز، والتباين، والفحوص الأساسية لسهولة الوصول.",
          ),
          t(
            "Simple design tokens: colors, spacing, typography, and component consistency.",
            "متغيّرات تصميم بسيطة: الألوان، والتباعد، والخطوط، واتساق المكوّنات.",
          ),
        ],
        task: t(
          "Add mobile/tablet/desktop layouts to the dashboard and build an accessible request form with realistic fields and error-message placeholders.",
          "أضف إلى لوحة المعلومات تخطيطات للهاتف والجهاز اللوحي والحاسوب، وابنِ نموذج طلب يراعي سهولة الوصول بحقول واقعية وأماكن مخصّصة لرسائل الخطأ.",
        ),
        done: t(
          "Navigation, list, and form remain usable at three screen sizes; controls are keyboard-accessible and have visible labels.",
          "يبقى التنقّل والقائمة والنموذج قابلة للاستخدام في ثلاثة أحجام للشاشة؛ ويمكن الوصول إلى عناصر التحكم بلوحة المفاتيح ولها تسميات ظاهرة.",
        ),
        link: docs.accessibility,
        skillId: "accessibility",
      },
      {
        title: t(
          "Week 4: Monthly Integration & UI Review",
          "الأسبوع 4: التكامل الشهري ومراجعة الواجهة",
        ),
        topics: [
          t(
            "Refactoring CSS and HTML for readability and consistency.",
            "إعادة هيكلة CSS وHTML لتسهيل القراءة وتحقيق الاتساق.",
          ),
          t(
            "Browser DevTools, responsive inspection, layout regressions, and manual test cases.",
            "أدوات المطوّر في المتصفح، وفحص التجاوب، وأعطال التخطيط المستجدّة، وحالات الاختبار اليدوية.",
          ),
          t(
            "Presenting design decisions, documenting setup, and responding to review feedback.",
            "عرض قرارات التصميم، وتوثيق خطوات الإعداد، والرد على ملاحظات المراجعة.",
          ),
        ],
        task: t(
          "Complete and polish the three-page static Employee Request Portal; submit a PR, README, screenshots, and a 10-minute demo.",
          "أكمل بوابة طلبات الموظفين الثابتة المكوّنة من ثلاث صفحات وحسّنها؛ ثم قدّم طلب دمج، وملف README، ولقطات شاشة، وعرضًا توضيحيًا مدته 10 دقائق.",
        ),
        done: t(
          "All three pages satisfy the month-one project checklist and the trainee can adjust a layout on request without copying a tutorial.",
          "تستوفي الصفحات الثلاث قائمة تحقق مشروع الشهر الأول، ويستطيع المتدرّب تعديل أحد التخطيطات عند الطلب دون النسخ من درس تعليمي.",
        ),
        gate: [
          t(
            "Use Flexbox for one-dimensional components and Grid for the page-level dashboard layout.",
            "استخدم Flexbox للمكوّنات أحادية البعد، وGrid لتخطيط صفحة لوحة المعلومات.",
          ),
          t(
            "All three screens work at approximately 375px, 768px, and 1440px without horizontal overflow.",
            "تعمل الشاشات الثلاث عند عرض 375px و768px و1440px تقريبًا دون تجاوز أفقي.",
          ),
          t(
            "Use semantic headings, correctly associated form labels, visible keyboard focus, and meaningful empty states.",
            "استخدم عناوين دلالية، وتسميات مرتبطة بحقولها ارتباطًا صحيحًا، وتركيزًا ظاهرًا عند استخدام لوحة المفاتيح، وحالات فراغ مفيدة.",
          ),
          t(
            "Explain when Flexbox is preferable to Grid and demonstrate a layout change live.",
            "اشرح متى يكون Flexbox أفضل من Grid، ونفّذ تغييرًا في التخطيط أمام المقيّم مباشرة.",
          ),
        ],
        skillId: "css",
      },
    ],
  },
  {
    title: t("JavaScript Fundamentals", "أساسيات JavaScript"),
    weeks: [
      {
        title: t("Week 5: JavaScript Core Syntax", "الأسبوع 5: الصياغة الأساسية في JavaScript"),
        topics: [
          t(
            "let/const, types, operators, conditionals, loops, functions, and return values.",
            "التصريح عبر let/const، والأنواع، والمعاملات، والشروط، والحلقات، والدوال، والقيم المُعادة.",
          ),
          t(
            "Writing small pure functions and using console/debugger to inspect behavior.",
            "كتابة دوال نقية صغيرة، وفحص سلوكها باستخدام console/debugger.",
          ),
          t(
            "Basic problem-solving by breaking requirements into functions.",
            "حل المشكلات الأساسي بتقسيم المتطلبات إلى دوال.",
          ),
        ],
        task: t(
          "Write utility functions that validate sample requests, classify priority, format titles, and calculate counts by status; run them in the console or a simple script.",
          "اكتب دوال مساعدة تتحقق من صحة طلبات تجريبية، وتصنّف أولويتها، وتنسّق عناوينها، وتحسب عددها حسب الحالة؛ ثم شغّلها في وحدة التحكم أو في برنامج نصي بسيط.",
        ),
        done: t(
          "At least five functions work with normal, missing, and invalid inputs; the trainee explains each without reading notes.",
          "تعمل خمس دوال على الأقل مع المدخلات العادية والناقصة وغير الصالحة؛ ويشرح المتدرّب كلًا منها دون قراءة من ملاحظاته.",
        ),
        link: docs.javascript,
        skillId: "javascript",
      },
      {
        title: t(
          "Week 6: Arrays, Objects & Data Transformations",
          "الأسبوع 6: المصفوفات والكائنات وتحويل البيانات",
        ),
        topics: [
          t(
            "Objects, arrays, iteration, map(), filter(), find(), reduce(), and sort().",
            "الكائنات، والمصفوفات، والتكرار، والدوال map() وfilter() وfind() وreduce() وsort().",
          ),
          t(
            "Immutability basics, destructuring, and useful string/date operations.",
            "أساسيات عدم تغيير البيانات الأصلية، وتفكيك البنى، وعمليات مفيدة على النصوص والتواريخ.",
          ),
          t("Separating application data from display logic.", "فصل بيانات التطبيق عن منطق العرض."),
        ],
        task: t(
          "Represent 15 fictional support requests as objects; implement pure search, filter, sort, status summary, and request-update functions.",
          "مثّل 15 طلب دعم خياليًا على هيئة كائنات؛ ثم نفّذ دوال نقية للبحث والتصفية والترتيب وملخّص الحالات وتحديث الطلب.",
        ),
        done: t(
          "Functions return expected results without mutating inputs unexpectedly; include at least five manually documented test cases.",
          "تعيد الدوال النتائج المتوقعة دون تغيير المدخلات على نحو غير متوقع؛ وأرفق خمس حالات اختبار على الأقل موثّقة يدويًا.",
        ),
        link: docs.javascript,
        skillId: "javascript",
      },
      {
        title: t(
          "Week 7: DOM, Events & Form Validation",
          "الأسبوع 7: عناصر DOM والأحداث والتحقق من النماذج",
        ),
        topics: [
          t(
            "DOM selection, dynamic rendering, event listeners, form submissions, and event delegation.",
            "تحديد عناصر DOM، والعرض الديناميكي، ومستمعات الأحداث، وإرسال النماذج، وتفويض الأحداث.",
          ),
          t(
            "FormData, input validation, user feedback, and accessible state changes.",
            "الكائن FormData، والتحقق من المدخلات، وإبلاغ المستخدم بنتيجة ما فعله، وتغييرات الحالة التي تراعي سهولة الوصول.",
          ),
          t(
            "Avoiding unsafe HTML injection and unnecessary global state.",
            "تجنّب حقن HTML غير الآمن والاستخدام غير الضروري للحالة العامة (global state).",
          ),
        ],
        task: t(
          "Connect the request form to the list so a user can add a request, mark it complete, and delete it without reloading the page.",
          "اربط نموذج الطلب بالقائمة حتى يستطيع المستخدم إضافة طلب، وتمييزه بأنه مكتمل، وحذفه دون إعادة تحميل الصفحة.",
        ),
        done: t(
          "Valid submissions update the UI; invalid submissions show clear messages; no uncaught console errors occur.",
          "تُحدَّث الواجهة عند الإرسال الصالح؛ وتظهر رسائل واضحة عند الإرسال غير الصالح؛ ولا تظهر في وحدة التحكم أخطاء غير معالَجة.",
        ),
        skillId: "javascript",
      },
      {
        title: t(
          "Week 8: Browser Storage, Async JavaScript & Review",
          "الأسبوع 8: تخزين المتصفح والبرمجة غير المتزامنة والمراجعة",
        ),
        topics: [
          t(
            "JSON, localStorage, promises, async/await, fetch(), HTTP fundamentals, and try/catch.",
            "صيغة JSON، والتخزين localStorage، والوعود (promises)، وasync/await، والدالة fetch()، وأساسيات HTTP، وtry/catch.",
          ),
          t(
            "Loading/error states, persisted data, and event-driven UI updates.",
            "حالات التحميل والخطأ، والبيانات المحفوظة، وتحديث الواجهة استجابةً للأحداث.",
          ),
          t("Practical debugging and a monthly demonstration.", "تتبّع الأخطاء عمليًا، وعرض توضيحي شهري."),
        ],
        task: t(
          "Finish the Request Tracker with localStorage, filters, counters, edit/delete actions, and an optional sample-data fetch from a local JSON file.",
          "أنهِ متتبّع الطلبات باستخدام localStorage، مع عوامل التصفية، والعدّادات، وإجراءات التعديل والحذف، وجلب اختياري لبيانات تجريبية من ملف JSON محلي.",
        ),
        done: t(
          "Create/read/update/delete works and survives refresh; search/filters are reliable; failures are handled visibly rather than silently.",
          "تعمل عمليات الإنشاء والقراءة والتحديث والحذف وتبقى نتائجها بعد تحديث الصفحة؛ والبحث وعوامل التصفية موثوقة؛ وتُعالَج الإخفاقات بشكل ظاهر لا صامت.",
        ),
        gate: [
          t(
            "Create and edit requests through a working, validated form.",
            "أنشئ الطلبات وعدّلها من خلال نموذج يعمل ويتحقق من المدخلات.",
          ),
          t(
            "Search and filter by request status; show counts and useful empty/error feedback.",
            "ابحث في الطلبات وصفِّها حسب حالتها؛ واعرض الأعداد ورسائل مفيدة عند الفراغ أو الخطأ.",
          ),
          t(
            "Data survives a browser refresh using localStorage.",
            "تبقى البيانات محفوظة في localStorage بعد إعادة تحميل الصفحة.",
          ),
          t(
            "Explain DOM events, array methods, functions, and async/await in a short live exercise.",
            "اشرح أحداث DOM، ودوال المصفوفات، والدوال، وasync/await في تمرين مباشر قصير.",
          ),
        ],
        skillId: "javascript",
      },
    ],
  },
  {
    title: t(
      "Modern JavaScript, TypeScript & React",
      "لغة JavaScript الحديثة وTypeScript وReact",
    ),
    weeks: [
      {
        title: t(
          "Week 9: JavaScript Modules, Tooling & Unit Tests",
          "الأسبوع 9: وحدات JavaScript والأدوات واختبارات الوحدة",
        ),
        topics: [
          t(
            "ES modules, import/export, npm, package.json, Vite, and browser/source debugging.",
            "وحدات ES، وimport/export، وأداة npm، والملف package.json، وأداة Vite، وتتبّع الأخطاء في المتصفح وفي الشيفرة المصدرية.",
          ),
          t(
            "Testable pure functions and the basics of Vitest.",
            "دوال نقية قابلة للاختبار، وأساسيات Vitest.",
          ),
          t(
            "Git pull requests, incremental commits, and resolving review comments.",
            "طلبات الدمج في Git، وحفظ التغييرات على دفعات متتابعة، ومعالجة ملاحظات المراجعة.",
          ),
        ],
        task: t(
          "Refactor the vanilla JS tracker into modules (data, helpers, rendering, storage) and add five Vitest tests for validation/filtering logic.",
          "أعد هيكلة المتتبّع المكتوب بلغة JavaScript الخالصة إلى وحدات (البيانات، والدوال المساعدة، والعرض، والتخزين)، وأضف خمسة اختبارات Vitest لمنطق التحقق والتصفية.",
        ),
        done: t(
          "Application behavior is unchanged; tests pass from a documented command; modules have clear responsibilities.",
          "يبقى سلوك التطبيق دون تغيير؛ وتنجح الاختبارات بأمر موثّق؛ ولكل وحدة مسؤولية واضحة.",
        ),
        link: docs.vitest,
        skillId: "testing",
      },
      {
        title: t("Week 10: TypeScript Fundamentals", "الأسبوع 10: أساسيات TypeScript"),
        topics: [
          t(
            "Types, interfaces, union types, optional properties, narrowing, and function signatures.",
            "الأنواع، والواجهات (interfaces)، وأنواع الاتحاد، والخصائص الاختيارية، وتضييق الأنواع، وتواقيع الدوال.",
          ),
          t(
            "Typed arrays/objects, strict mode, compiler errors, and avoiding any.",
            "المصفوفات والكائنات محدّدة الأنواع، والوضع الصارم، وأخطاء المترجم، وتجنّب النوع any.",
          ),
          t(
            "Designing Request and RequestStatus types for application logic.",
            "تصميم النوعين Request وRequestStatus لمنطق التطبيق.",
          ),
        ],
        task: t(
          "Create a strict TypeScript version of the request data models and utility functions, including validation and status transitions.",
          "أنشئ بلغة TypeScript في وضعها الصارم نسخة من نماذج بيانات الطلبات ودوالها المساعدة، بما فيها التحقق من الصحة وانتقالات الحالة.",
        ),
        done: t(
          "Type checking passes; invalid status values are rejected by the compiler; trainee explains types vs runtime validation.",
          "ينجح فحص الأنواع؛ ويرفض المترجم قيم الحالة غير الصالحة؛ ويشرح المتدرّب الفرق بين الأنواع والتحقق أثناء التشغيل.",
        ),
        link: docs.typescript,
        skillId: "typescript",
      },
      {
        title: t("Week 11: React Fundamentals", "الأسبوع 11: أساسيات React"),
        topics: [
          t(
            "React components, JSX/TSX, props, composition, lists, keys, and conditional rendering.",
            "مكوّنات React، وصيغة JSX/TSX، والخصائص (props)، وتركيب المكوّنات، والقوائم، والمفاتيح، والعرض الشرطي.",
          ),
          t("React development using Vite + TypeScript.", "التطوير بمكتبة React باستخدام Vite + TypeScript."),
          t(
            "Component boundaries and the distinction between props and state.",
            "حدود المكوّنات، والفرق بين الخصائص (props) والحالة (state).",
          ),
        ],
        task: t(
          "Recreate the static request dashboard in React using typed Header, Sidebar, SummaryCard, RequestCard, and RequestList components.",
          "أعد بناء لوحة معلومات الطلبات الثابتة بمكتبة React باستخدام المكوّنات محدّدة الأنواع Header وSidebar وSummaryCard وRequestCard وRequestList.",
        ),
        done: t(
          "UI uses reusable components, renders sample data correctly, and has no React key warnings.",
          "تستخدم الواجهة مكوّنات قابلة لإعادة الاستخدام، وتعرض البيانات التجريبية عرضًا صحيحًا، ولا تظهر فيها تحذيرات React المتعلقة بالمفاتيح.",
        ),
        link: docs.react,
        skillId: "react",
      },
      {
        title: t("Week 12: React State, Events & Forms", "الأسبوع 12: الحالة والأحداث والنماذج في React"),
        topics: [
          t(
            "useState, controlled inputs, lifting state, and derived state.",
            "الخطّاف useState، والحقول المتحكَّم بها، ورفع الحالة إلى المكوّن الأب، والحالة المشتقة.",
          ),
          t(
            "Form handlers, immutable list updates, and localStorage synchronization.",
            "معالجات النماذج، وتحديث القوائم دون تغيير الأصل، والمزامنة مع localStorage.",
          ),
          t(
            "Empty states and user feedback in state-driven interfaces.",
            "حالات الفراغ وإبلاغ المستخدم بنتيجة ما فعله في الواجهات التي تقودها الحالة.",
          ),
        ],
        task: t(
          "Implement create-request, status-change, search, filter, and persistent storage in the React app.",
          "نفّذ في تطبيق React إنشاء الطلبات، وتغيير الحالة، والبحث، والتصفية، والتخزين الدائم.",
        ),
        done: t(
          "Features work without direct manual DOM manipulation; component state updates predictably and persists across refresh.",
          "تعمل الميزات دون تعديل يدوي مباشر لعناصر DOM؛ وتتغيّر حالة المكوّنات على نحو يمكن توقّعه وتبقى بعد تحديث الصفحة.",
        ),
        skillId: "react",
      },
      {
        title: t(
          "Week 13: React Project Completion & Evaluation",
          "الأسبوع 13: إكمال مشروع React وتقييمه",
        ),
        topics: [
          t(
            "useEffect fundamentals and avoiding unnecessary effects.",
            "أساسيات useEffect، وتجنّب التأثيرات غير الضرورية.",
          ),
          t(
            "Code cleanup, file organization, accessibility, and error investigation.",
            "تنظيف الشيفرة، وتنظيم الملفات، وسهولة الوصول، والبحث في أسباب الأخطاء.",
          ),
          t(
            "Unit tests, pull-request review, and presentation of technical choices.",
            "اختبارات الوحدة، ومراجعة طلبات الدمج، وعرض الخيارات التقنية.",
          ),
        ],
        task: t(
          "Complete the React + TypeScript Request Board, write at least five relevant tests, and demonstrate the code in a monthly review.",
          "أكمل لوحة الطلبات المبنية باستخدام React + TypeScript، واكتب خمسة اختبارات مناسبة على الأقل، واعرض الشيفرة في المراجعة الشهرية.",
        ),
        done: t(
          "Monthly project checklist passes; the trainee can make a small unscripted change live and explain component/state boundaries.",
          "يستوفي المشروع قائمة القبول الشهرية؛ ويستطيع المتدرّب إجراء تغيير صغير غير معدّ مسبقًا أمام المقيّم، وشرح حدود المكوّنات والحالة.",
        ),
        gate: [
          t(
            "Build with strict TypeScript and no unexplained any types.",
            "ابنِ المشروع بلغة TypeScript في وضعها الصارم دون أي استخدام غير مبرَّر للنوع any.",
          ),
          t(
            "Use at least five reusable React components and clear props/state ownership.",
            "استخدم خمسة مكوّنات React قابلة لإعادة الاستخدام على الأقل، مع ملكية واضحة للخصائص والحالة.",
          ),
          t(
            "Support creating, filtering, updating, and persisting requests.",
            "وفّر إنشاء الطلبات وتصفيتها وتحديثها وحفظها.",
          ),
          t(
            "Demonstrate at least five meaningful automated utility/component tests.",
            "اعرض خمسة اختبارات آلية مفيدة على الأقل للدوال المساعدة والمكوّنات.",
          ),
        ],
        skillId: "react",
      },
    ],
  },
  {
    title: t("React Applications & REST APIs", "تطبيقات React وواجهات REST البرمجية"),
    weeks: [
      {
        title: t("Week 14: Routing & Frontend Structure", "الأسبوع 14: التوجيه وبنية الواجهة الأمامية"),
        topics: [
          t(
            "React Router, route parameters, navigation, and not-found pages.",
            "مكتبة React Router، ومعلَمات المسارات، والتنقّل، وصفحات «غير موجود».",
          ),
          t(
            "Page versus component responsibilities and basic feature-based directories.",
            "الفرق بين مسؤوليات الصفحة ومسؤوليات المكوّن، وتنظيم أساسي للمجلدات حسب الميزات.",
          ),
          t(
            "Reusable typed request models and URL state basics.",
            "نماذج طلبات محدّدة الأنواع وقابلة لإعادة الاستخدام، وأساسيات حفظ الحالة في عنوان URL.",
          ),
        ],
        task: t(
          "Create dashboard, request list, new request, request details, and 404 routes; make the navigation and deep links work.",
          "أنشئ مسارات للوحة المعلومات، وقائمة الطلبات، وطلب جديد، وتفاصيل الطلب، وصفحة 404؛ واجعل التنقّل والروابط المباشرة تعمل.",
        ),
        done: t(
          "Refreshing a nested route works in the development environment; links preserve expected routes and no route is a dead end.",
          "يعمل تحديث الصفحة على مسار متداخل في بيئة التطوير؛ وتحافظ الروابط على المسارات المتوقعة ولا ينتهي أي مسار إلى طريق مسدود.",
        ),
        skillId: "react",
      },
      {
        title: t(
          "Week 15: REST APIs & Asynchronous UI",
          "الأسبوع 15: واجهات REST البرمجية والواجهات غير المتزامنة",
        ),
        topics: [
          t(
            "HTTP methods/status codes, JSON, request/response contracts, fetch(), and headers.",
            "طرق HTTP ورموز الحالة، وصيغة JSON، وعقود الطلب والاستجابة، والدالة fetch()، والترويسات.",
          ),
          t(
            "Loading, error, cancellation/race-condition basics, and reusable API client functions.",
            "حالات التحميل والخطأ، وأساسيات الإلغاء وحالات التسابق، ودوال قابلة لإعادة الاستخدام للاتصال بالواجهة البرمجية.",
          ),
          t(
            "Using a supplied mock API rather than hard-coded component data.",
            "استخدام واجهة برمجية وهمية جاهزة بدلًا من بيانات مكتوبة داخل المكوّنات.",
          ),
        ],
        task: t(
          "Connect request listing and creation to a local mock REST API (such as JSON Server) through a typed API service module.",
          "اربط عرض الطلبات وإنشاءها بواجهة REST وهمية محلية (مثل JSON Server) عبر وحدة خدمة محدّدة الأنواع للواجهة البرمجية.",
        ),
        done: t(
          "Lists refresh from the API, requests can be submitted, and network failures produce an actionable message.",
          "تُحدَّث القوائم من الواجهة البرمجية، ويمكن إرسال الطلبات، وعند تعطّل الشبكة تظهر رسالة توضّح ما يمكن فعله.",
        ),
        skillId: "react",
      },
      {
        title: t("Week 16: Forms, Tailwind & UI Testing", "الأسبوع 16: النماذج وTailwind واختبار الواجهة"),
        topics: [
          t(
            "Field-level validation, controlled form patterns, and accessible messaging.",
            "التحقق من كل حقل على حدة، وأنماط النماذج المتحكَّم بها، ورسائل تراعي سهولة الوصول.",
          ),
          t(
            "Tailwind CSS and a small reusable component layer; optional guided use of approved shadcn/ui components.",
            "إطار Tailwind CSS وطبقة صغيرة من المكوّنات القابلة لإعادة الاستخدام؛ واستخدام اختياري موجَّه لمكوّنات shadcn/ui المعتمدة.",
          ),
          t(
            "React Testing Library/Vitest basics focused on user interactions.",
            "أساسيات React Testing Library/Vitest مع التركيز على تفاعلات المستخدم.",
          ),
        ],
        task: t(
          "Style the API-driven request form and request list with Tailwind, add clear validation, and test three key interactions.",
          "نسّق باستخدام Tailwind نموذج الطلب وقائمة الطلبات المرتبطين بالواجهة البرمجية، وأضف تحققًا واضحًا من المدخلات، واختبر ثلاثة تفاعلات رئيسية.",
        ),
        done: t(
          "Valid and invalid submissions are handled; visible labels and focus are retained; at least three interaction tests pass.",
          "تُعالَج عمليات الإرسال الصالحة وغير الصالحة؛ وتبقى التسميات والتركيز ظاهرة؛ وتنجح ثلاثة اختبارات تفاعل على الأقل.",
        ),
        link: docs.tailwind,
        skillId: "testing",
      },
      {
        title: t(
          "Week 17: End-to-End Frontend Workflow & Review",
          "الأسبوع 17: سير عمل الواجهة الأمامية الكامل والمراجعة",
        ),
        topics: [
          t(
            "Mock REST CRUD, feature completeness, refactoring, and regression testing.",
            "عمليات CRUD على واجهة REST وهمية، واكتمال الميزات، وإعادة الهيكلة، واختبار الانحدار.",
          ),
          t(
            "Handling missing records, API errors, empty lists, and responsive behavior.",
            "معالجة السجلات المفقودة، وأخطاء الواجهة البرمجية، والقوائم الفارغة، والسلوك المتجاوب.",
          ),
          t(
            "Pull-request review, short demo, and explaining the frontend data flow.",
            "مراجعة طلب الدمج، وعرض توضيحي قصير، وشرح تدفق البيانات في الواجهة الأمامية.",
          ),
        ],
        task: t(
          "Finish request list/detail/create/update, search/filter, and error/loading states with a mock API; submit a reviewed PR.",
          "أكمل قائمة الطلبات وتفاصيلها وإنشاءها وتحديثها، والبحث والتصفية، وحالات الخطأ والتحميل باستخدام واجهة برمجية وهمية؛ ثم قدّم طلب دمج تمت مراجعته.",
        ),
        done: t(
          "All defined workflows run against the mock API, and the trainee can trace a click through React to the HTTP request.",
          "تعمل جميع مسارات العمل المحددة مع الواجهة البرمجية الوهمية، ويستطيع المتدرّب تتبّع نقرة واحدة عبر React حتى طلب HTTP.",
        ),
        gate: [
          t(
            "Implement list, detail, create, and update flows against a provided mock REST API.",
            "نفّذ مسارات عرض القائمة والتفاصيل والإنشاء والتحديث مع واجهة REST وهمية جاهزة.",
          ),
          t(
            "Show distinct loading, empty, success, validation, and network-error states.",
            "اعرض حالات متمايزة للتحميل، والفراغ، والنجاح، والتحقق من المدخلات، وأخطاء الشبكة.",
          ),
          t(
            "Use semantic components, accessible forms, and responsive layouts.",
            "استخدم مكوّنات دلالية، ونماذج تراعي سهولة الوصول، وتخطيطات متجاوبة.",
          ),
          t(
            "Include at least three UI-focused automated tests.",
            "أرفق ثلاثة اختبارات آلية على الأقل تركّز على الواجهة.",
          ),
        ],
        skillId: "react",
      },
    ],
  },
  {
    title: t("Node.js, Express & PostgreSQL", "الخادم: Node.js وExpress وPostgreSQL"),
    weeks: [
      {
        title: t(
          "Week 18: Node.js & Express Fundamentals (JavaScript)",
          "الأسبوع 18: أساسيات Node.js وExpress (بلغة JavaScript)",
        ),
        topics: [
          t(
            "Node.js runtime versus the browser, npm scripts, ES modules, environment variables, and async/await on the server.",
            "الفرق بين بيئة التشغيل Node.js والمتصفح، وأوامر npm، ووحدات ES، ومتغيرات البيئة، وasync/await على الخادم.",
          ),
          t(
            "Express 5 routing, middleware, parsing JSON, HTTP methods/status codes, and centralized error handling.",
            "التوجيه في Express 5، والبرمجيات الوسيطة (middleware)، وتحليل JSON، وطرق HTTP ورموز الحالة، والمعالجة المركزية للأخطاء.",
          ),
          t(
            "Organizing route handlers, service functions, and an in-memory data store.",
            "تنظيم معالجات المسارات، ودوال الخدمات، ومخزن بيانات في الذاكرة.",
          ),
        ],
        task: t(
          "Create an Express API in JavaScript with GET /requests, GET /requests/:id, POST /requests, and PATCH /requests/:id/status using in-memory sample data.",
          "أنشئ بلغة JavaScript واجهة برمجية بإطار Express توفّر GET /requests وGET /requests/:id وPOST /requests وPATCH /requests/:id/status باستخدام بيانات تجريبية في الذاكرة.",
        ),
        done: t(
          "Run the server from a README command; demonstrate the four endpoints with an API client; invalid requests and missing IDs return deliberate HTTP errors.",
          "يُشغَّل الخادم بأمر مذكور في ملف README؛ وتُعرض نقاط الوصول الأربع باستخدام عميل للواجهات البرمجية؛ وتعيد الطلبات غير الصالحة والمعرّفات غير الموجودة أخطاء HTTP مقصودة.",
        ),
        link: docs.express,
        skillId: "node",
      },
      {
        title: t("Week 19: Relational Databases & SQL", "الأسبوع 19: قواعد البيانات العلائقية ولغة SQL"),
        topics: [
          t(
            "PostgreSQL tables, primary and foreign keys, unique/check constraints, nullability, and relationships.",
            "جداول PostgreSQL، والمفاتيح الأساسية والأجنبية، وقيود التفرّد والتحقق، وقبول القيم الفارغة، والعلاقات.",
          ),
          t(
            "SELECT, INSERT, UPDATE, DELETE, JOIN, basic indexes, and transactions.",
            "أوامر SELECT وINSERT وUPDATE وDELETE وJOIN، والفهارس الأساسية، والمعاملات (transactions).",
          ),
          t(
            "Modeling user profiles, requests, and status-history records using synthetic data.",
            "نمذجة ملفات المستخدمين، والطلبات، وسجلات تاريخ الحالة باستخدام بيانات مصطنعة.",
          ),
        ],
        task: t(
          "Create PostgreSQL schema scripts and write SQL queries to create, search, update, and summarize requests; draw a concise ER diagram.",
          "أنشئ ملفات مخطط قاعدة البيانات في PostgreSQL، واكتب استعلامات SQL لإنشاء الطلبات والبحث فيها وتحديثها وتلخيصها؛ وارسم مخطط كيانات وعلاقات (ER) موجزًا.",
        ),
        done: t(
          "Demonstrate CRUD and one JOIN using SQL; explain constraints and recreate the schema from version-controlled scripts.",
          "اعرض عمليات CRUD وعملية JOIN واحدة باستخدام SQL؛ واشرح القيود، وأعد إنشاء المخطط من ملفات محفوظة في نظام إدارة الإصدارات.",
        ),
        link: docs.postgresql,
        skillId: "postgresql",
      },
      {
        title: t(
          "Week 20: Express + TypeScript + PostgreSQL",
          "الأسبوع 20: الجمع بين Express وTypeScript وPostgreSQL",
        ),
        topics: [
          t(
            "Migrating Express JavaScript to strict TypeScript; typed request/response helpers and code separation.",
            "تحويل مشروع Express من JavaScript إلى TypeScript في وضعها الصارم؛ ودوال مساعدة محدّدة الأنواع للطلب والاستجابة، وفصل أجزاء الشيفرة.",
          ),
          t(
            "Connecting through node-postgres (pg), connection pools, parameterized SQL, and transaction basics.",
            "الاتصال عبر node-postgres (pg)، ومجمّعات الاتصال، واستعلامات SQL ذات المعلَمات، وأساسيات المعاملات (transactions).",
          ),
          t(
            "Runtime validation with Zod, error middleware, request filters, and controlled status transitions.",
            "التحقق أثناء التشغيل باستخدام Zod، وبرمجية وسيطة للأخطاء، وعوامل تصفية الطلبات، وانتقالات حالة مضبوطة.",
          ),
        ],
        task: t(
          "Convert the Express API to TypeScript, connect it to PostgreSQL using pg, and replace the in-memory store with persistent CRUD operations.",
          "حوّل واجهة Express البرمجية إلى TypeScript، واربطها بقاعدة PostgreSQL باستخدام pg، واستخدم عمليات CRUD دائمة بدلًا من مخزن الذاكرة.",
        ),
        done: t(
          "Typecheck passes; data survives a server restart; SQL uses query parameters; malformed payloads and illegal status changes fail safely.",
          "ينجح فحص الأنواع؛ وتبقى البيانات بعد إعادة تشغيل الخادم؛ وتستخدم استعلامات SQL المعلَمات؛ وتُرفض البيانات المشوّهة وتغييرات الحالة غير المسموح بها بأمان.",
        ),
        link: docs.nodePostgres,
        skillId: "node",
      },
      {
        title: t(
          "Week 21: Backend Testing, Migrations & Review",
          "الأسبوع 21: اختبار الخادم وترحيل قاعدة البيانات والمراجعة",
        ),
        topics: [
          t(
            "Versioned SQL migration files, seed scripts, database configuration, and reproducible setup.",
            "ملفات ترحيل SQL مرقّمة الإصدارات، وبرامج تعبئة البيانات الأولية، وإعدادات قاعدة البيانات، وإعداد يمكن تكراره.",
          ),
          t(
            "Vitest + Supertest for route, validation, not-found, and database integration tests.",
            "استخدام Vitest + Supertest لاختبار المسارات، والتحقق من المدخلات، وحالات «غير موجود»، والتكامل مع قاعدة البيانات.",
          ),
          t(
            "API README, request/response samples, logging, and tracing a request through Express to SQL.",
            "ملف README للواجهة البرمجية، وأمثلة للطلبات والاستجابات، وتسجيل الأحداث، وتتبّع الطلب عبر Express حتى SQL.",
          ),
        ],
        task: t(
          "Deliver the Express + TypeScript Requests API with SQL migrations, seed data, API examples, and at least eight automated backend tests.",
          "سلّم واجهة الطلبات البرمجية المبنية باستخدام Express + TypeScript مع ملفات ترحيل SQL، وبيانات أولية، وأمثلة للاستخدام، وثمانية اختبارات آلية على الأقل للخادم.",
        ),
        done: t(
          "A reviewer can install and run the API from scratch; tests and typechecks pass; the trainee explains routing, validation, SQL, and error handling.",
          "يستطيع المراجِع تثبيت الواجهة البرمجية وتشغيلها من الصفر؛ وتنجح الاختبارات وفحوص الأنواع؛ ويشرح المتدرّب التوجيه، والتحقق من المدخلات، وSQL، ومعالجة الأخطاء.",
        ),
        gate: [
          t(
            "Expose and document list/detail/create/status-update endpoints backed by PostgreSQL.",
            "وفّر ووثّق نقاط الوصول لعرض القائمة والتفاصيل والإنشاء وتحديث الحالة، معتمدةً على PostgreSQL.",
          ),
          t(
            "Use parameterized SQL, database constraints, repeatable migrations, and seed data.",
            "استخدم استعلامات SQL ذات المعلَمات، وقيود قاعدة البيانات، وعمليات ترحيل قابلة للتكرار، وبيانات أولية.",
          ),
          t(
            "Validate request bodies at runtime and return correct 400/404/500-class responses.",
            "تحقق من محتوى الطلبات أثناء التشغيل، وأعد استجابات صحيحة من فئات 400/404/500.",
          ),
          t(
            "Pass at least eight meaningful API tests; keep unauthenticated endpoints isolated from public access until Month 6.",
            "اجتز ثمانية اختبارات مفيدة على الأقل للواجهة البرمجية؛ وأبقِ نقاط الوصول التي لا تتطلب مصادقة معزولة عن الوصول العام حتى الشهر السادس.",
          ),
        ],
        link: docs.supertest,
        skillId: "testing",
      },
    ],
  },
  {
    title: t(
      "Full-Stack JavaScript Integration & Capstone",
      "التكامل الشامل بلغة JavaScript والمشروع الختامي",
    ),
    weeks: [
      {
        title: t("Week 22: React ↔ Express Integration", "الأسبوع 22: التكامل بين React وExpress"),
        topics: [
          t(
            "Typed frontend API clients, HTTP contracts, CORS, environment variables, and consistent error handling.",
            "شيفرة محدّدة الأنواع في الواجهة الأمامية للاتصال بالواجهة البرمجية، وعقود HTTP، وآلية CORS، ومتغيرات البيئة، ومعالجة متسقة للأخطاء.",
          ),
          t(
            "Connecting React queries and mutations to the real Node.js/Express API.",
            "ربط عمليات القراءة والتعديل في React بالواجهة البرمجية الحقيقية المبنية باستخدام Node.js/Express.",
          ),
          t(
            "Synchronizing frontend views with PostgreSQL-backed state; validating failure and refresh scenarios.",
            "مزامنة شاشات الواجهة الأمامية مع الحالة المحفوظة في PostgreSQL؛ والتحقق من حالات الإخفاق وتحديث الصفحة.",
          ),
        ],
        task: t(
          "Replace the frontend mock API with Express endpoints; demonstrate create, list, detail, and status-update flows saved in PostgreSQL.",
          "استخدم نقاط وصول Express بدلًا من الواجهة البرمجية الوهمية؛ واعرض مسارات الإنشاء وعرض القائمة والتفاصيل وتحديث الحالة محفوظةً في PostgreSQL.",
        ),
        done: t(
          "The React app issues real HTTP calls to the Node server, persists data across restarts, and clearly handles loading and server errors.",
          "يرسل تطبيق React طلبات HTTP حقيقية إلى خادم Node، وتبقى البيانات بعد إعادة التشغيل، ويتعامل بوضوح مع حالات التحميل وأخطاء الخادم.",
        ),
        skillId: "node",
      },
      {
        title: t(
          "Week 23: Supabase Auth & Backend Authorization",
          "الأسبوع 23: المصادقة عبر Supabase Auth والتفويض في الخادم",
        ),
        topics: [
          t(
            "Supabase Auth in a separate training project; access tokens, sessions, and JWT verification concepts.",
            "خدمة Supabase Auth في مشروع تدريبي منفصل؛ ورموز الوصول، والجلسات، ومفاهيم التحقق من JWT.",
          ),
          t(
            "Validating token signature, issuer, audience, and expiry on the Express backend; role and owner checks.",
            "التحقق في خادم Express من توقيع الرمز، وجهة إصداره، والجهة المقصودة به، وانتهاء صلاحيته؛ وفحص الدور والملكية.",
          ),
          t(
            "Storing roles in a server-controlled source; protecting routes; 401 versus 403; never trusting client-supplied permissions.",
            "تخزين الأدوار في مصدر يتحكم به الخادم؛ وحماية المسارات؛ والفرق بين 401 و403؛ وعدم الوثوق أبدًا بصلاحيات يرسلها العميل.",
          ),
        ],
        task: t(
          "Add sign-in to React and authorization middleware to Express; employees see only their requests, while IT agents access the managed queue.",
          "أضف تسجيل الدخول إلى React وبرمجية وسيطة للتفويض إلى Express؛ بحيث يرى الموظفون طلباتهم فقط، ويصل موظفو تقنية المعلومات إلى قائمة الانتظار التي يديرونها.",
        ),
        done: t(
          "Direct HTTP attempts to access another employee's request or perform IT-only updates fail; backend security does not depend on hidden UI controls.",
          "تفشل محاولات HTTP المباشرة للوصول إلى طلب موظف آخر أو لإجراء تحديثات خاصة بموظفي تقنية المعلومات؛ ولا يعتمد أمان الخادم على إخفاء عناصر الواجهة.",
        ),
        link: docs.supabase,
        skillId: "node",
      },
      {
        title: t("Week 24: Testing, Security & Reliability", "الأسبوع 24: الاختبار والأمان والموثوقية"),
        topics: [
          t(
            "Vitest + Supertest API tests; Vitest + React Testing Library component tests; Playwright end-to-end scenarios.",
            "اختبارات الواجهة البرمجية باستخدام Vitest + Supertest؛ واختبارات المكوّنات باستخدام Vitest + React Testing Library؛ وسيناريوهات شاملة باستخدام Playwright.",
          ),
          t(
            "SQL injection prevention through parameters, server-side validation, secrets, error responses, and logging hygiene.",
            "منع حقن SQL باستخدام المعلَمات، والتحقق في الخادم، وحماية الأسرار، واستجابات الأخطاء، وخلوّ السجلات من البيانات الحساسة.",
          ),
          t(
            "Negative access tests, empty/error states, responsive behavior, and keyboard accessibility.",
            "اختبارات رفض الوصول غير المصرَّح به، وحالات الفراغ والخطأ، والسلوك المتجاوب، وسهولة الوصول بلوحة المفاتيح.",
          ),
        ],
        task: t(
          "Test employee submission, IT-agent resolution, forbidden cross-user access, invalid payloads, and core frontend workflows.",
          "اختبر إرسال الموظف للطلب، ومعالجة موظف تقنية المعلومات له، ومنع الوصول إلى بيانات مستخدم آخر، والبيانات غير الصالحة، ومسارات العمل الأساسية في الواجهة الأمامية.",
        ),
        done: t(
          "Pass at least 10 backend, five frontend, and two E2E tests; trainee demonstrates both failed unauthorized calls and working authorized flows.",
          "تنجح 10 اختبارات على الأقل للخادم، وخمسة للواجهة الأمامية، واختباران شاملان (E2E)؛ ويعرض المتدرّب فشل الطلبات غير المصرَّح بها ونجاح المسارات المصرَّح بها.",
        ),
        link: docs.playwright,
        skillId: "testing",
      },
      {
        title: t("Week 25: CI, Deployment & Documentation", "الأسبوع 25: التكامل المستمر والنشر والتوثيق"),
        topics: [
          t(
            "Node.js build/runtime configuration, environment separation, database connection settings, and staging fundamentals.",
            "إعدادات البناء والتشغيل في Node.js، وفصل البيئات، وإعدادات الاتصال بقاعدة البيانات، وأساسيات بيئة ما قبل الإنتاج.",
          ),
          t(
            "GitHub Actions for lint, typecheck, and tests; investigating CI failures and reviewing logs.",
            "استخدام GitHub Actions لفحص الشيفرة والأنواع وتشغيل الاختبارات؛ والبحث في أسباب إخفاق التكامل المستمر ومراجعة السجلات.",
          ),
          t(
            "README, architecture diagram, database migration/seed instructions, and handover documentation.",
            "ملف README، ومخطط البنية، وتعليمات ترحيل قاعدة البيانات وتعبئتها، ووثائق التسليم.",
          ),
        ],
        task: t(
          "Set up CI and an approved staging environment or reproducible local runbook; document how frontend, API, and database start together.",
          "أعدّ التكامل المستمر وبيئة ما قبل إنتاج معتمدة أو دليل تشغيل محليًا يمكن تكراره؛ ووثّق كيف تُشغَّل الواجهة الأمامية والواجهة البرمجية وقاعدة البيانات معًا.",
        ),
        done: t(
          "Another developer can run the app from README steps; CI checks pass; no credentials are committed or shipped to the browser.",
          "يستطيع مطوّر آخر تشغيل التطبيق باتباع خطوات ملف README؛ وتنجح فحوص التكامل المستمر؛ ولا تُحفظ أي بيانات اعتماد في المستودع أو تُرسل إلى المتصفح.",
        ),
      },
      {
        title: t(
          "Week 26: Final Capstone & Practical Assessment",
          "الأسبوع 26: المشروع الختامي والتقييم العملي",
        ),
        topics: [
          t(
            "Regression testing, fixing high-priority bugs, and reviewing application security boundaries.",
            "اختبار الانحدار، وإصلاح الأخطاء ذات الأولوية العالية، ومراجعة الحدود الأمنية للتطبيق.",
          ),
          t(
            "Explaining the end-to-end flow: React → HTTP → Express → PostgreSQL → response.",
            "شرح المسار الكامل: من React عبر HTTP ثم Express ثم PostgreSQL وصولًا إلى الاستجابة.",
          ),
          t(
            "A small unscripted change request, live debugging, architectural tradeoffs, and next learning goals.",
            "طلب تغيير صغير غير معدّ مسبقًا، وتتبّع أخطاء مباشر، والمفاضلات في بنية التطبيق، وأهداف التعلّم التالية.",
          ),
        ],
        task: t(
          "Demonstrate the complete IT Request Tracker, both user roles, backend authorization, tests, and an unscripted change under supervision.",
          "اعرض متتبّع طلبات تقنية المعلومات كاملًا، بدورَي المستخدمين، والتفويض في الخادم، والاختبارات، وتغييرًا غير معدّ مسبقًا تحت الإشراف.",
        ),
        done: t(
          "All core capstone gates pass; trainee scores ≥80/100, with no blocking authorization or data-integrity defects.",
          "تُجتاز جميع البوابات الأساسية للمشروع الختامي؛ ويحصل المتدرّب على ما لا يقل عن 80/100، دون عيوب في التفويض أو سلامة البيانات تمنع الاجتياز.",
        ),
        gate: [
          t(
            "Employees can sign in, submit requests, and access only their own requests.",
            "يستطيع الموظفون تسجيل الدخول، وإرسال الطلبات، والوصول إلى طلباتهم فقط.",
          ),
          t(
            "IT agents can view the queue, update status, and record resolution notes.",
            "يستطيع موظفو تقنية المعلومات عرض قائمة الانتظار، وتحديث الحالة، وتدوين ملاحظات الحل.",
          ),
          t(
            "Authorization is enforced in Express middleware/route services, never only through the frontend.",
            "يُفرض التفويض في برمجيات Express الوسيطة أو خدمات المسارات، لا عبر الواجهة الأمامية وحدها أبدًا.",
          ),
          t(
            "Deliver ≥10 backend tests, ≥5 frontend tests, and ≥2 E2E flows; no known critical security issue.",
            "سلّم ما لا يقل عن 10 اختبارات للخادم، و5 للواجهة الأمامية، ومسارين شاملين (E2E)؛ دون أي مشكلة أمنية حرجة معروفة.",
          ),
          t(
            "Provide a staging demo if approved or a fully reproducible local demo, plus setup and handover documentation.",
            "قدّم عرضًا على بيئة ما قبل الإنتاج إن ووفق عليها، أو عرضًا محليًا يمكن تكراره بالكامل، مع وثائق الإعداد والتسليم.",
          ),
        ],
        finalGates: [
          t(
            "Functional: submit, list, detail, filter, and status update work with persistent records.",
            "وظائف التطبيق: يعمل الإرسال وعرض القائمة والتفاصيل والتصفية وتحديث الحالة مع سجلات محفوظة بشكل دائم.",
          ),
          t(
            "Security: anonymous, wrong-role, and wrong-owner requests are rejected at the API boundary.",
            "الأمان: تُرفض عند مدخل الواجهة البرمجية طلبات المجهولين، وأصحاب الدور الخطأ، وغير المالكين.",
          ),
          t(
            "Tests: at least 10 meaningful backend tests, 5 frontend tests, and 2 Playwright end-to-end paths.",
            "الاختبارات: ما لا يقل عن 10 اختبارات مفيدة للخادم، و5 اختبارات للواجهة الأمامية، ومسارين شاملين باستخدام Playwright.",
          ),
          t(
            "Usability: responsive at phone, tablet, and desktop; form labels, keyboard focus, and understandable errors.",
            "سهولة الاستخدام: تصميم متجاوب على الهاتف والجهاز اللوحي والحاسوب؛ وتسميات لحقول النماذج، وتركيز ظاهر للوحة المفاتيح، ورسائل خطأ مفهومة.",
          ),
          t(
            "Operations: no committed secrets; repeatable database setup; CI basic checks; staging demo if company-approved (otherwise reproducible local demo).",
            "التشغيل: لا أسرار محفوظة في المستودع؛ وإعداد قاعدة البيانات قابل للتكرار؛ وفحوص أساسية في التكامل المستمر؛ وعرض على بيئة ما قبل الإنتاج إن وافقت الشركة (وإلا فعرض محلي يمكن تكراره).",
          ),
          t(
            "Presentation: live end-to-end demo, 15-minute code walkthrough, and 20-minute unscripted change/debugging challenge.",
            "العرض التقديمي: عرض مباشر شامل، وجولة في الشيفرة مدتها 15 دقيقة، وتحدٍّ غير معدّ مسبقًا للتغيير وتتبّع الأخطاء مدته 20 دقيقة.",
          ),
        ],
      },
    ],
  },
];
