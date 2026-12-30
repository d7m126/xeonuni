"use client";

import {
  Check,
  Circle,
  ExternalLink,
  Hourglass,
  PencilLine,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { type FocusEvent, useEffect, useId, useRef, useState } from "react";
import { isReturned } from "@/lib/dashboard/progress";
import type { PathStep, StepStatus } from "@/lib/dashboard/types";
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
export type LineStep = Omit<PathStep, "dueDate" | "returned"> & {
  due?: string;
  returned?: { comment: string; date: string };
};

/** The current, overdue and returned labels of a step, or of a whole track. */
export function StepFlags({
  current,
  overdue,
  returned,
  wholeTrack,
  className,
}: {
  current?: boolean;
  overdue: boolean;
  returned: boolean;
  /** On a track's row the texts name the step, so the whole track does not read as late. */
  wholeTrack?: boolean;
  className?: string;
}) {
  const t = useTranslations("learningPath");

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
          {t(wholeTrack ? "returnedStep" : "returned")}
        </span>
      )}
    </span>
  );
}

/** One connected line of steps, with the selected step's details below it. */
export function LearningPath({
  steps,
  labelledBy,
  official,
  start,
  headingLevel,
}: {
  steps: LineStep[];
  labelledBy: string;
  /** An unofficial path has target dates, not due dates. */
  official: boolean;
  /** The path's start date, shown above the first step. */
  start?: string;
  /** The heading level of the details panel. */
  headingLevel: 2 | 3;
}) {
  const t = useTranslations("learningPath");
  const id = useId();
  const panelId = `${id}-panel`;
  const titleId = `${id}-title`;

  const initial =
    steps.find((step) => step.isCurrent) ??
    steps.find((step) => step.status !== "done") ??
    steps.at(-1);
  const [selectedId, setSelectedId] = useState<string>();
  const selected = steps.find((step) => step.id === selectedId);
  const link = selected?.link?.trim();
  const dueLabel = t(official ? "due" : "target");
  const Heading = `h${headingLevel}` as const;
  const Subheading = `h${headingLevel + 1}` as "h3" | "h4";

  const scroller = useRef<HTMLDivElement>(null);
  const initialButton = useRef<HTMLButtonElement>(null);
  const [overflows, setOverflows] = useState(false);

  // A scrollbar would sit between a step and the panel, so the two are only joined without one.
  useEffect(() => {
    const line = scroller.current;
    if (!line) return;
    const observer = new ResizeObserver(() => setOverflows(line.scrollWidth > line.clientWidth));
    observer.observe(line);
    return () => observer.disconnect();
  }, []);

  // Keyboard focus shows the whole step by scrolling the line only. A click must not move it.
  function revealFocused({ currentTarget: button }: FocusEvent<HTMLButtonElement>) {
    const line = scroller.current;
    if (!line || !button.matches(":focus-visible")) return;
    const lineBox = line.getBoundingClientRect();
    const buttonBox = button.getBoundingClientRect();
    const left =
      Math.min(buttonBox.left - lineBox.left, 0) + Math.max(buttonBox.right - lineBox.right, 0);
    line.scrollBy({ left, behavior: "instant" });
  }

  // Brings the current step into view by scrolling the line only, never the page.
  useEffect(() => {
    const line = scroller.current;
    const button = initialButton.current;
    if (!line || !button) return;
    const lineBox = line.getBoundingClientRect();
    const buttonBox = button.getBoundingClientRect();
    line.scrollBy({
      left: buttonBox.left + buttonBox.width / 2 - (lineBox.left + lineBox.width / 2),
      behavior: "instant",
    });
  }, []);

  if (steps.length === 0) return <p className="mt-6 text-muted-foreground">{t("empty")}</p>;

  // The line and the open panel read as one shape, unless a scrollbar sits between them.
  const joined = selected !== undefined && !overflows;

  return (
    <div className="mt-6">
      {/* Without a scrollbar it sits 2px over the panel, so the selected step opens into it. */}
      <div
        ref={scroller}
        className={cn(
          "relative z-10 overflow-x-auto [scrollbar-width:thin]",
          joined && "-mb-0.5 forced-colors:mb-0",
          selected && overflows && "mb-2",
        )}
      >
        <ol aria-labelledby={labelledBy} className="grid auto-cols-[minmax(7.5rem,1fr)] grid-flow-col">
          {steps.map((step, index) => {
            const { Icon, marker } = statusStyles[step.status];
            const isSelected = step.id === selected?.id;
            const isDone = step.status === "done";
            // A stretch of the line is completed when the steps at both of its ends are done.
            const halves = [
              index > 0 && { side: "start-0", done: isDone && steps[index - 1].status === "done" },
              index < steps.length - 1 && {
                side: "start-1/2",
                done: isDone && steps[index + 1].status === "done",
              },
            ];

            // The end date is the last step's due or target date.
            const dates = [
              index === 0 && { label: t("start"), date: start },
              index === steps.length - 1 && { label: t("end"), date: step.due },
            ].flatMap((item) => (item && item.date ? [item] : []));

            return (
              // Two shared rows: the dates, then the steps, so every step starts at the same height.
              <li key={step.id} className="relative row-span-2 grid grid-rows-subgrid">
                {dates.length > 0 && (
                  <p className="row-start-1 flex flex-wrap items-end justify-center gap-x-4 self-end pb-2 text-center text-sm">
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
                <button
                  ref={step.id === initial?.id ? initialButton : undefined}
                  type="button"
                  aria-expanded={isSelected}
                  aria-controls={isSelected ? panelId : undefined}
                  aria-current={step.isCurrent ? "step" : undefined}
                  onClick={() => setSelectedId(isSelected ? undefined : step.id)}
                  onFocus={revealFocused}
                  className={cn(
                    "row-start-2 flex min-h-11 w-full cursor-pointer flex-col items-center gap-1 border-2 px-1.5 pt-2 pb-3 text-center transition-colors focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset forced-colors:focus-visible:-outline-offset-6",
                    joined ? "rounded-t-lg border-b-0" : "rounded-lg",
                    isSelected
                      ? "border-primary bg-card forced-colors:border-[Highlight]"
                      : "border-transparent hover:bg-muted forced-colors:border-[Canvas]",
                  )}
                >
                  <span className="flex h-14 items-center">
                    <span
                      className={cn(
                        "relative z-20 flex items-center justify-center rounded-full border-2",
                        step.isCurrent ? "size-14 ring-4 ring-accent ring-inset" : "size-10",
                        marker,
                      )}
                    >
                      <Icon aria-hidden className={step.isCurrent ? "size-6" : "size-5"} />
                    </span>
                  </span>
                  <span
                    className={cn(
                      "text-sm leading-snug text-balance",
                      step.isCurrent ? "font-bold" : "font-medium",
                    )}
                  >
                    <bdi>{step.title}</bdi>
                  </span>
                  <span className="sr-only">{t(`status.${step.status}`)}</span>
                  {step.due && (
                    <span className="sr-only">
                      {dueLabel} {step.due}
                    </span>
                  )}
                  <StepFlags
                    overdue={step.isOverdue}
                    returned={isReturned(step)}
                    className="flex-col empty:hidden"
                  />
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      {selected && (
        <div
          id={panelId}
          role="region"
          aria-labelledby={titleId}
          className="rounded-lg border-2 border-primary bg-card p-5 text-card-foreground"
        >
          <Heading id={titleId} className="text-lg font-semibold">
            <bdi>{selected.title}</bdi>
          </Heading>
          <StepFlags
            current={selected.isCurrent}
            overdue={selected.isOverdue}
            returned={isReturned(selected)}
            className="mt-2 gap-3 empty:hidden"
          />
          <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
            {[
              { label: t("statusLabel"), value: t(`status.${selected.status}`) },
              ...(selected.due ? [{ label: dueLabel, value: selected.due }] : []),
              ...(selected.skill ? [{ label: t("skill"), value: <bdi>{selected.skill}</bdi> }] : []),
            ].map(({ label, value }) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          {selected.description && (
            <p className="mt-4 max-w-2xl leading-relaxed whitespace-pre-line">
              <bdi>{selected.description}</bdi>
            </p>
          )}
          {selected.notes && (
            <div className="mt-4 max-w-2xl">
              <p className="text-sm text-muted-foreground">{t("notes")}</p>
              <p className="leading-relaxed whitespace-pre-line">
                <bdi>{selected.notes}</bdi>
              </p>
            </div>
          )}
          {/* Only web addresses become links: anything else could run code, so it stays text. */}
          {link && (
            <p className="mt-4">
              {/^https?:\/\//i.test(link) ? (
                <a
                  href={link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-sm font-semibold text-primary underline underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden"
                >
                  <ExternalLink aria-hidden className="size-4 shrink-0 rtl:-scale-x-100" />
                  {t("link")}
                </a>
              ) : (
                <bdi>{link}</bdi>
              )}
            </p>
          )}
          {selected.returned && (
            <div className="mt-4 max-w-2xl rounded-md bg-muted p-4">
              <Subheading className="font-semibold">{t("mentorComment")}</Subheading>
              <p className="text-sm text-muted-foreground">
                {selected.returned.date}
              </p>
              <p className="mt-2 leading-relaxed whitespace-pre-line"><bdi>{selected.returned.comment}</bdi></p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
