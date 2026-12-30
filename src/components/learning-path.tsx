"use client";

import { Check, Circle, Hourglass, PencilLine, TriangleAlert, Undo2 } from "lucide-react";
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
  due: string;
  returned?: { comment: string; date: string };
};

/** The current, overdue and returned labels of a step. */
function StepFlags({ step, className }: { step: LineStep; className?: string }) {
  const t = useTranslations("learningPath");

  return (
    <span className={cn("flex flex-wrap items-center gap-1 text-xs font-semibold", className)}>
      {step.isCurrent && (
        <span className="rounded-full bg-accent px-2 py-0.5 text-accent-foreground">
          {t("current")}
        </span>
      )}
      {step.isOverdue && (
        <span className="inline-flex items-center gap-1 text-destructive">
          <TriangleAlert aria-hidden className="size-3.5" />
          {t("overdue")}
        </span>
      )}
      {isReturned(step) && (
        <span className="inline-flex items-center gap-1">
          <Undo2 aria-hidden className="size-3.5 rtl:-scale-x-100" />
          {t("returned")}
        </span>
      )}
    </span>
  );
}

/** One connected line of steps, with the selected step's details below it. */
export function LearningPath({ steps, labelledBy }: { steps: LineStep[]; labelledBy: string }) {
  const t = useTranslations("learningPath");
  const id = useId();
  const panelId = `${id}-panel`;
  const titleId = `${id}-title`;

  const initial =
    steps.find((step) => step.isCurrent) ??
    steps.find((step) => step.status !== "done") ??
    steps.at(-1);
  const [selectedId, setSelectedId] = useState(initial?.id);
  const selected = steps.find((step) => step.id === selectedId) ?? initial;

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

  if (!selected) return <p className="mt-6 text-muted-foreground">{t("empty")}</p>;

  return (
    <div className="mt-6">
      {/* Without a scrollbar it sits 2px over the panel, so the selected step opens into it. */}
      <div
        ref={scroller}
        className={cn(
          "relative z-10 overflow-x-auto [scrollbar-width:thin]",
          overflows ? "mb-2" : "-mb-0.5 forced-colors:mb-0",
        )}
      >
        <ol aria-labelledby={labelledBy} className="flex">
          {steps.map((step, index) => {
            const { Icon, marker } = statusStyles[step.status];
            const isSelected = step.id === selected.id;
            const isDone = step.status === "done";
            // A stretch of the line is completed when the steps at both of its ends are done.
            const halves = [
              index > 0 && { side: "start-0", done: isDone && steps[index - 1].status === "done" },
              index < steps.length - 1 && {
                side: "start-1/2",
                done: isDone && steps[index + 1].status === "done",
              },
            ];

            return (
              <li key={step.id} className="relative flex min-w-30 shrink-0 grow basis-0">
                {halves.map(
                  (half) =>
                    half && (
                      // Centered on the markers: 2px border + 8px padding + half of the 56px row.
                      <span
                        key={half.side}
                        aria-hidden
                        className={cn(
                          "pointer-events-none absolute top-9.5 z-10 w-1/2 -translate-y-1/2",
                          half.side,
                          half.done ? "h-1.5 bg-primary" : "h-0.5 bg-input",
                        )}
                      />
                    ),
                )}
                <button
                  ref={step.id === initial?.id ? initialButton : undefined}
                  type="button"
                  aria-pressed={isSelected}
                  aria-controls={panelId}
                  aria-current={step.isCurrent ? "step" : undefined}
                  onClick={() => setSelectedId(step.id)}
                  onFocus={revealFocused}
                  className={cn(
                    "flex min-h-11 w-full cursor-pointer flex-col items-center gap-1 border-2 px-1.5 pt-2 pb-3 text-center transition-colors focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset forced-colors:focus-visible:-outline-offset-6",
                    overflows ? "rounded-lg" : "rounded-t-lg border-b-0",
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
                  <span className="text-xs text-muted-foreground">
                    {t(`status.${step.status}`)}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    <span className="sr-only">{t("due")} </span>
                    {step.due}
                  </span>
                  <StepFlags step={step} className="flex-col" />
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div
        id={panelId}
        role="region"
        aria-labelledby={titleId}
        className="rounded-lg border-2 border-primary bg-card p-5 text-card-foreground"
      >
        <h3 id={titleId} className="text-lg font-semibold">
          <bdi>{selected.title}</bdi>
        </h3>
        <StepFlags step={selected} className="mt-2 gap-3 empty:hidden" />
        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3">
          {[
            { label: t("statusLabel"), value: t(`status.${selected.status}`) },
            { label: t("due"), value: selected.due },
            ...(selected.skill ? [{ label: t("skill"), value: <bdi>{selected.skill}</bdi> }] : []),
          ].map(({ label, value }) => (
            <div key={label}>
              <dt className="text-sm text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 max-w-2xl leading-relaxed">
          <bdi>{selected.description}</bdi>
        </p>
        {selected.returned && (
          <div className="mt-4 max-w-2xl rounded-md bg-muted p-4">
            <h4 className="font-semibold">{t("mentorComment")}</h4>
            <p className="text-sm text-muted-foreground">
              {selected.returned.date}
            </p>
            <p className="mt-2 leading-relaxed"><bdi>{selected.returned.comment}</bdi></p>
          </div>
        )}
      </div>
    </div>
  );
}
