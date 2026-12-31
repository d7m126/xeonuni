"use client";

import {
  Check,
  Circle,
  Hourglass,
  PencilLine,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FocusEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { type Drafts, StepReview, WebLink } from "@/components/step-review";
import { UserText } from "@/components/user-text";
import { Link } from "@/i18n/navigation";
import { isReturned } from "@/lib/dashboard/progress";
import type { PathStep, StepStatus } from "@/lib/dashboard/types";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const statusStyles: Record<StepStatus, { Icon: typeof Check; marker: string }> = {
  todo: { Icon: Circle, marker: "border-dashed border-input bg-card text-muted-foreground" },
  in_progress: { Icon: PencilLine, marker: "border-primary bg-card text-primary" },
  waiting_review: {
    Icon: Hourglass,
    marker: "border-primary bg-secondary text-secondary-foreground",
  },
  done: { Icon: Check, marker: "border-primary bg-primary text-primary-foreground" },
};

/** A step ready to show. Dates arrive as text, formatted on the server. */
export type LineStep = Omit<PathStep, "dueDate"> & { due?: string };

/** The current, overdue and returned labels of a step, or of a big step or track. */
export function StepFlags({
  current,
  overdue,
  returned,
  wholeTrack,
  other,
  waiting,
  className,
}: {
  current?: boolean;
  overdue: boolean;
  returned: boolean;
  /** For a track or big step the texts name the step, so the whole of it does not read as late. */
  wholeTrack?: boolean;
  /** Someone else is reading, so nothing was returned to "you". */
  other?: boolean;
  /** How many steps wait for review, shown to mentors and the admin. */
  waiting?: number;
  className?: string;
}) {
  const t = useTranslations("learningPath");
  const locale = useLocale();

  return (
    <span className={cn("flex flex-wrap items-center gap-1 text-xs font-semibold", className)}>
      {current && (
        <span className="rounded-full bg-accent px-2 py-0.5 text-accent-foreground">
          {t("current")}
        </span>
      )}
      {overdue && (
        <span className="inline-flex items-center gap-1 text-destructive">
          <TriangleAlert aria-hidden className="size-3.5" />
          {t(wholeTrack ? "overdueStep" : "overdue")}
        </span>
      )}
      {returned && (
        <span className="inline-flex items-center gap-1">
          <Undo2 aria-hidden className="size-3.5 rtl:-scale-x-100" />
          {wholeTrack
            ? t(other ? "returnedStepOther" : "returnedStep")
            : t(other ? "returnedOther" : "returned")}
        </span>
      )}
      {Boolean(waiting) && (
        <span className="inline-flex items-center gap-1 text-primary">
          <Hourglass aria-hidden className="size-3.5 shrink-0" />
          {t("waitingCount", { number: formatNumber(waiting!, locale) })}
        </span>
      )}
    </span>
  );
}

type LineItem = { id: string; title: string; status: StepStatus; isCurrent: boolean };

/**
 * The connected line that big steps and steps share: dates, connectors, scrolling and the item's
 * shape. `renderItem` turns an item into its link or button.
 */
function Line<T extends LineItem>({
  items,
  labelledBy,
  start,
  end,
  selectedId,
  renderItem,
}: {
  items: T[];
  labelledBy: string;
  /** Shown above the first item. */
  start?: string;
  /** Shown above the last item. */
  end?: string;
  /** The item whose details are open below the line. */
  selectedId?: string;
  renderItem: (
    item: T,
    props: {
      className: string;
      onFocus: (event: FocusEvent<HTMLElement>) => void;
      "aria-current"?: "step";
    },
  ) => ReactNode;
}) {
  const t = useTranslations("learningPath");
  const scroller = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  const current =
    items.find((item) => item.isCurrent) ??
    items.find((item) => item.status !== "done") ??
    items.at(-1);
  // The line opens with the item before the current one at its start edge.
  const anchor = Math.max(items.findIndex((item) => item === current) - 1, 0);

  useEffect(() => {
    const line = scroller.current;
    const list = line?.querySelector("ol");
    if (!line || !list) return;
    // A whole number of items fills the line, and snapping stops a swipe on an item's edge.
    const fit = () => {
      const minimum = 6.75 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      const width = line.clientWidth;
      list.style.gridAutoColumns =
        list.children.length * minimum > width
          ? `${width / Math.max(Math.floor(width / minimum), 1)}px`
          : "";
    };
    fit();
    const first = list.querySelector("[data-anchor]");
    if (first) {
      const lineBox = line.getBoundingClientRect();
      const box = first.getBoundingClientRect();
      const rtl = getComputedStyle(line).direction === "rtl";
      // Only the line scrolls, never the page.
      line.scrollBy({
        left: rtl ? box.right - lineBox.right : box.left - lineBox.left,
        behavior: "instant",
      });
    }
    const observer = new ResizeObserver(() => {
      fit();
      setOverflows(line.scrollWidth > line.clientWidth);
    });
    observer.observe(line);
    return () => observer.disconnect();
  }, []);

  // Keyboard focus shows the whole item by scrolling the line only. A click must not move it.
  function revealFocused({ currentTarget: item }: FocusEvent<HTMLElement>) {
    const line = item.closest("ol")?.parentElement;
    if (!line || !item.matches(":focus-visible")) return;
    const lineBox = line.getBoundingClientRect();
    const itemBox = item.getBoundingClientRect();
    const left =
      Math.min(itemBox.left - lineBox.left, 0) + Math.max(itemBox.right - lineBox.right, 0);
    line.scrollBy({ left, behavior: "instant" });
  }

  // The line and the open panel read as one shape, unless a scrollbar sits between them.
  const joined = selectedId !== undefined && !overflows;

  return (
    // Without a scrollbar it sits 2px over the panel, so the selected step opens into it.
    <div
      ref={scroller}
      className={cn(
        "relative z-10 snap-x snap-mandatory overflow-x-auto [scrollbar-width:thin]",
        joined && "-mb-0.5 forced-colors:mb-0",
        selectedId !== undefined && overflows && "mb-2",
      )}
    >
      <ol aria-labelledby={labelledBy} className="grid auto-cols-[minmax(6.75rem,1fr)] grid-flow-col">
        {items.map((item, index) => {
          const isDone = item.status === "done";
          // A stretch of the line is completed when the items at both of its ends are done.
          const halves = [
            index > 0 && { side: "start-0", done: isDone && items[index - 1].status === "done" },
            index < items.length - 1 && {
              side: "start-1/2",
              done: isDone && items[index + 1].status === "done",
            },
          ];
          const dates = [
            index === 0 && { label: t("start"), date: start },
            index === items.length - 1 && { label: t("end"), date: end },
          ].flatMap((entry) => (entry && entry.date ? [entry] : []));

          return (
            // Two shared rows: the dates, then the items, so every item starts at the same height.
            <li
              key={item.id}
              data-anchor={index === anchor || undefined}
              className="relative row-span-2 grid snap-start grid-rows-subgrid"
            >
              {dates.length > 0 && (
                <p className="row-start-1 flex flex-wrap items-end justify-center gap-x-4 self-end pb-2 text-center text-xs sm:text-sm">
                  {dates.map(({ label, date }) => (
                    <span key={label}>
                      <span className="block text-muted-foreground">{label}</span>
                      <span className="block font-semibold">{date}</span>
                    </span>
                  ))}
                </p>
              )}
              {halves.map(
                (half) =>
                  half && (
                    // Centered on the markers: 2px border + 8px padding + half of the 56px row.
                    <span
                      key={half.side}
                      aria-hidden
                      className={cn(
                        "pointer-events-none absolute top-9.5 z-10 row-start-2 w-1/2 -translate-y-1/2",
                        half.side,
                        half.done ? "h-1.5 bg-primary" : "h-0.5 bg-input",
                      )}
                    />
                  ),
              )}
              {renderItem(item, {
                className: cn(
                  "row-start-2 flex min-h-11 w-full cursor-pointer flex-col items-center gap-1 border-2 px-1.5 pt-2 pb-3 text-center transition-colors focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset forced-colors:focus-visible:-outline-offset-6",
                  joined ? "rounded-t-lg border-b-0" : "rounded-lg",
                  item.id === selectedId
                    ? "border-primary bg-card forced-colors:border-[Highlight]"
                    : "border-transparent hover:bg-muted forced-colors:border-[Canvas]",
                ),
                onFocus: revealFocused,
                "aria-current": item.isCurrent ? "step" : undefined,
              })}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The marker, title and spoken status at the top of every item. */
function ItemHead({ item, titleClassName }: { item: LineItem; titleClassName?: string }) {
  const t = useTranslations("learningPath");
  const { Icon, marker } = statusStyles[item.status];

  return (
    <>
      <span className="flex h-14 items-center">
        <span
          className={cn(
            "relative z-20 flex items-center justify-center rounded-full border-2",
            item.isCurrent ? "size-14 ring-4 ring-accent ring-inset" : "size-10",
            marker,
          )}
        >
          <Icon aria-hidden className={item.isCurrent ? "size-6" : "size-5"} />
        </span>
      </span>
      <span
        className={cn(
          "text-sm leading-snug text-balance",
          item.isCurrent ? "font-bold" : "font-medium",
          titleClassName,
        )}
      >
        <UserText>{item.title}</UserText>
      </span>
      <span className="sr-only">{t(`status.${item.status}`)}</span>
    </>
  );
}

/** A big step ready to show, with the address of its own page. */
export type LineBigStep = LineItem & {
  href: string;
  progress: string;
  overdue: boolean;
  returned: boolean;
  waiting?: number;
};

/** A path's big steps. Each one opens its own page of steps. */
export function BigStepLine({
  bigSteps,
  labelledBy,
  start,
  end,
  other,
}: {
  bigSteps: LineBigStep[];
  labelledBy: string;
  start?: string;
  end?: string;
  other?: boolean;
}) {
  const t = useTranslations("learningPath");

  if (bigSteps.length === 0) return <p className="mt-6 text-muted-foreground">{t("empty")}</p>;

  return (
    <div className="mt-6">
      <Line
        items={bigSteps}
        labelledBy={labelledBy}
        start={start}
        end={end}
        renderItem={(bigStep, props) => (
          <Link href={bigStep.href} {...props}>
            <ItemHead item={bigStep} titleClassName="text-primary underline underline-offset-4" />
            <span className="text-xs text-muted-foreground">{bigStep.progress}</span>
            <StepFlags
              wholeTrack
              other={other}
              overdue={bigStep.overdue}
              returned={bigStep.returned}
              waiting={bigStep.waiting}
              className="flex-col empty:hidden"
            />
          </Link>
        )}
      />
    </div>
  );
}

/** A big step's line of steps, with the selected step's details below it. */
export function LearningPath({
  steps,
  labelledBy,
  official,
  start,
  other,
  actor,
  traineeName = "",
}: {
  steps: LineStep[];
  labelledBy: string;
  /** An unofficial path has target dates, not due dates. */
  official: boolean;
  /** The big step's start date, shown above the first step. */
  start?: string;
  other?: boolean;
  /** Who may act on these steps; missing when nobody here may. */
  actor?: "trainee" | "mentor";
  traineeName?: string;
}) {
  const t = useTranslations("learningPath");
  const tReview = useTranslations("stepReview");
  const id = useId();
  const panelId = `${id}-panel`;
  const titleId = `${id}-title`;

  const [selectedId, setSelectedId] = useState<string>();
  const selected = steps.find((step) => step.id === selectedId);
  const [drafts, setDrafts] = useState<Drafts>({});
  const link = selected?.link?.trim();
  const dueLabel = t(official ? "due" : "target");

  if (steps.length === 0) return <p className="mt-6 text-muted-foreground">{t("empty")}</p>;

  return (
    <div className="mt-6">
      <Line
        items={steps}
        labelledBy={labelledBy}
        start={start}
        // The end date is the last step's due or target date.
        end={steps.at(-1)?.due}
        selectedId={selected?.id}
        renderItem={(step, props) => {
          const isSelected = step.id === selected?.id;
          return (
            <button
              type="button"
              aria-expanded={isSelected}
              aria-controls={isSelected ? panelId : undefined}
              onClick={() => setSelectedId(isSelected ? undefined : step.id)}
              {...props}
            >
              <ItemHead item={step} />
              {step.due && (
                <span className="sr-only">
                  {dueLabel} {step.due}
                </span>
              )}
              <StepFlags
                other={other}
                overdue={step.isOverdue}
                returned={isReturned(step)}
                className="flex-col empty:hidden"
              />
            </button>
          );
        }}
      />

      {selected && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={titleId}
          className="rounded-lg border-2 border-primary bg-card p-5 text-card-foreground"
        >
          <h2 id={titleId} className="text-lg font-semibold">
            <UserText>{selected.title}</UserText>
          </h2>
          <StepFlags
            other={other}
            current={selected.isCurrent}
            overdue={selected.isOverdue}
            returned={isReturned(selected)}
            className="mt-2 gap-3 empty:hidden"
          />
          <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
            {[
              { label: t("statusLabel"), value: t(`status.${selected.status}`) },
              ...(selected.due ? [{ label: dueLabel, value: selected.due }] : []),
              ...(selected.skill ? [{ label: t("skill"), value: <UserText>{selected.skill}</UserText> }] : []),
              ...(selected.needsApproval === undefined
                ? []
                : [
                    {
                      label: tReview("approval"),
                      value: tReview(selected.needsApproval ? "needed" : "notNeeded"),
                    },
                  ]),
            ].map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {selected.description && (
            <p className="mt-4 max-w-2xl leading-relaxed whitespace-pre-line">
              <UserText>{selected.description}</UserText>
            </p>
          )}
          {selected.notes && (
            <div className="mt-4 max-w-2xl">
              <p className="text-sm text-muted-foreground">{t("notes")}</p>
              <p className="leading-relaxed whitespace-pre-line">
                <UserText>{selected.notes}</UserText>
              </p>
            </div>
          )}
          {link && (
            <p className="mt-4">
              <WebLink href={link}>{t("link")}</WebLink>
            </p>
          )}
          {/* One for each step, so typed text and messages never carry over to another. */}
          <StepReview
            key={selected.id}
            step={selected}
            actor={actor}
            other={other}
            traineeName={traineeName}
            drafts={drafts}
            setDrafts={setDrafts}
          />
        </div>
      )}
    </div>
  );
}
