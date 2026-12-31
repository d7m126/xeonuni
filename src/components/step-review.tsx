"use client";

// The part of a step's panel about review: what was sent, the answer, and what the reader can do.
import { ExternalLink } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import {
  type ComponentProps,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { isolated } from "@/components/dashboard/isolated";
import type { LineStep } from "@/components/learning-path";
import { Button } from "@/components/ui/button";
import { UserText } from "@/components/user-text";
import { formatNumber } from "@/lib/format";
import { markStepDone, reviewSubmission, sendStep, startStep } from "@/lib/step-actions";
import { type ChangeResult, type FieldError, maxLengths } from "@/lib/step-limits";
import { cn } from "@/lib/utils";

/** Only web addresses become links: anything else could run code, so it stays text. */
export function WebLink({
  href,
  newTabHint,
  children,
}: {
  href: string;
  /** For text that does not itself say that it opens a new tab. */
  newTabHint?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations("stepReview");
  if (!/^https?:\/\//i.test(href)) return <UserText>{href}</UserText>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-sm font-semibold wrap-anywhere text-primary underline underline-offset-4 focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden"
    >
      <ExternalLink aria-hidden className="size-4 shrink-0 rtl:-scale-x-100" />
      <span className="min-w-0">{children}</span>
      {newTabHint && <span className="sr-only">{t("newTab")}</span>}
    </a>
  );
}

type Errors = Extract<ChangeResult, { outcome: "invalid" }>["errors"];
type Run = (
  change: () => ReturnType<typeof startStep>,
  done: "started" | "sent" | "done" | "approved" | "returned",
) => Promise<Errors | undefined>;

/** Typed but not yet saved. */
type Draft = { note?: string; link?: string; comment?: string };
export type Drafts = Partial<Record<string, Draft>>;
type DraftProps = {
  draft: Draft;
  /** No change means forget the draft. */
  setDraft: (change?: Draft) => void;
};

export function StepReview({
  step,
  actor,
  other,
  traineeName,
  drafts,
  setDrafts,
}: {
  step: LineStep;
  actor?: "trainee" | "mentor";
  /** A mentor or the admin is reading about the trainee. */
  other?: boolean;
  traineeName: string;
  /** Kept above this panel, so typed text outlives closing it. */
  drafts: Drafts;
  setDrafts: Dispatch<SetStateAction<Drafts>>;
}) {
  const t = useTranslations("stepReview");
  const tPath = useTranslations("learningPath");
  const [message, setMessage] = useState<{ text: string; failed?: boolean }>();
  const [pending, setPending] = useState(false);
  // State updates too late to stop a second press.
  const busy = useRef(false);
  const status = useRef<HTMLDivElement>(null);

  // The button that was pressed is gone or has changed, so focus goes to what happened.
  useEffect(() => {
    if (message) status.current?.focus();
  }, [message]);

  const run: Run = async (change, done) => {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage(undefined);
    try {
      const result = await change();
      if (result.outcome === "invalid") return result.errors;
      setMessage(
        result.outcome === "ok"
          ? { text: t(done) }
          : { text: t(result.outcome), failed: true },
      );
    } catch (error) {
      // The request itself did not get through.
      console.error(error);
      setMessage({ text: t("failed"), failed: true });
    } finally {
      busy.current = false;
      setPending(false);
    }
  };

  const draftFor = (key: string): DraftProps => ({
    draft: drafts[key] ?? {},
    setDraft: (change) =>
      setDrafts((all) => ({ ...all, [key]: change && { ...all[key], ...change } })),
  });

  const { submission, approval, returned, completed } = step;
  const waiting = step.status === "waiting_review";
  let action: ReactNode;
  if (actor === "trainee" && step.status === "todo") {
    action = (
      <ActionButton pending={pending} onClick={() => run(() => startStep(step.id), "started")}>
        {t("start")}
      </ActionButton>
    );
  } else if (actor === "trainee" && step.status === "in_progress") {
    action = step.needsApproval ? (
      <SendForm stepId={step.id} pending={pending} run={run} {...draftFor(step.id)} />
    ) : (
      <ActionButton pending={pending} onClick={() => run(() => markStepDone(step.id), "done")}>
        {t("markDone")}
      </ActionButton>
    );
  } else if (actor === "mentor" && waiting && step.needsApproval && submission) {
    action = (
      <ReviewForm
        key={submission.id}
        submissionId={submission.id}
        pending={pending}
        run={run}
        {...draftFor(submission.id)}
      />
    );
  }

  return (
    <>
      {(submission || approval || returned || completed) && (
        <div className="mt-5 max-w-2xl border-t pt-4">
          {submission && (
            <>
              <p className="text-sm text-muted-foreground">
                {t("sentOn", { date: submission.date })}
              </p>
              {submission.note && (
                <>
                  <h3 className="mt-2 font-semibold">
                    {other ? t.rich("noteOf", { name: isolated(traineeName) }) : t("yourNote")}
                  </h3>
                  <p className="mt-1 leading-relaxed whitespace-pre-line">
                    <UserText>{submission.note}</UserText>
                  </p>
                </>
              )}
              {submission.link && (
                <p className="mt-1">
                  <WebLink href={submission.link} newTabHint>
                    <bdi dir="ltr">{submission.link.replace(/^https?:\/\//i, "")}</bdi>
                  </WebLink>
                </p>
              )}
            </>
          )}
          {returned && (
            <div className="mt-3 rounded-md bg-muted p-4">
              <h3 className="font-semibold">{tPath("mentorComment")}</h3>
              <p className="text-sm text-muted-foreground">{returned.date}</p>
              <p className="mt-2 leading-relaxed whitespace-pre-line">
                <UserText>{returned.comment}</UserText>
              </p>
            </div>
          )}
          {approval && (
            <div className="mt-3 rounded-md bg-muted p-4">
              <p className="font-semibold">
                {t.rich("approvedBy", {
                  name: isolated(approval.mentorName),
                  date: approval.date,
                })}
              </p>
              {approval.comment && (
                <p className="mt-2 leading-relaxed whitespace-pre-line">
                  <UserText>{approval.comment}</UserText>
                </p>
              )}
            </div>
          )}
          {completed && <p className="font-medium">{t("completedOn", { date: completed })}</p>}
        </div>
      )}
      {/* Always here, so that screen readers hear what is put into it. */}
      <div
        ref={status}
        role="status"
        tabIndex={-1}
        className={cn(
          "mt-4 rounded-sm font-semibold focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden empty:mt-0",
          message?.failed && "text-destructive",
        )}
      >
        {message?.text}
      </div>
      {action && <div className="mt-4 max-w-2xl">{action}</div>}
    </>
  );
}

/** Stays focusable while working: a disabled button would drop the keyboard's focus. */
function ActionButton({ pending, ...props }: ComponentProps<typeof Button> & { pending: boolean }) {
  return (
    <Button
      type="button"
      aria-disabled={pending || undefined}
      {...props}
      className={cn("w-full aria-disabled:opacity-50 sm:w-auto", props.className)}
    />
  );
}

function Field({
  label,
  hint,
  error,
  max,
  multiline,
  describedBy,
  invalid,
  value,
  onChange,
  inputRef,
  ltr,
}: {
  label: string;
  hint?: string;
  error?: FieldError;
  max: number;
  multiline?: boolean;
  /** A message shared with another field. */
  describedBy?: string;
  invalid?: boolean;
  value: string;
  onChange: (value: string) => void;
  inputRef: (element: HTMLElement | null) => void;
  ltr?: boolean;
}) {
  const t = useTranslations("stepReview");
  const locale = useLocale();
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`, describedBy]
    .filter(Boolean)
    .join(" ");
  const Control = multiline ? "textarea" : "input";

  return (
    <div>
      <label htmlFor={id} className="block font-semibold">
        {label}
      </label>
      <Control
        id={id}
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={multiline ? 3 : undefined}
        inputMode={ltr ? "url" : undefined}
        // Left empty, "auto" would put an Arabic page's caret on the wrong side.
        dir={ltr ? "ltr" : value ? "auto" : undefined}
        aria-invalid={Boolean(error) || invalid || undefined}
        aria-describedby={described || undefined}
        className="mt-1 block min-h-11 w-full rounded-md border border-input bg-card px-3 py-2 text-base focus-visible:ring-[3px] focus-visible:ring-ring focus-visible:outline-hidden aria-invalid:border-destructive"
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm font-semibold text-destructive">
          {t(`errors.${error}`, { max: formatNumber(max, locale) })}
        </p>
      )}
    </div>
  );
}

/** Field errors, and focus on the first field that has one. */
function useErrors() {
  const [errors, setErrors] = useState<Errors>({});
  const fields = useRef<Partial<Record<keyof Errors, HTMLElement | null>>>({});
  useEffect(() => {
    const first = (["form", "note", "link", "comment"] as const).find((name) => errors[name]);
    if (first) fields.current[first === "form" ? "note" : first]?.focus();
  }, [errors]);
  const ref = (name: keyof Errors) => (element: HTMLElement | null) => {
    fields.current[name] = element;
  };
  return { errors, setErrors, ref };
}

function SendForm({
  stepId,
  pending,
  run,
  draft: { note = "", link = "" },
  setDraft,
}: DraftProps & { stepId: string; pending: boolean; run: Run }) {
  const t = useTranslations("stepReview");
  const id = useId();
  const { errors, setErrors, ref } = useErrors();
  const emptyId = errors.form ? `${id}-empty` : undefined;

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={async (event) => {
        event.preventDefault();
        const send = async () => {
          const result = await sendStep(stepId, note, link);
          if (result.outcome === "ok") setDraft();
          return result;
        };
        setErrors((await run(send, "sent")) ?? {});
      }}
    >
      <Field
        label={t("note")}
        multiline
        max={maxLengths.note}
        error={errors.note}
        describedBy={emptyId}
        invalid={Boolean(errors.form)}
        value={note}
        onChange={(note) => setDraft({ note })}
        inputRef={ref("note")}
      />
      <Field
        label={t("linkLabel")}
        hint={t("sendHint")}
        ltr
        max={maxLengths.link}
        error={errors.link}
        describedBy={emptyId}
        invalid={Boolean(errors.form)}
        value={link}
        onChange={(link) => setDraft({ link })}
        inputRef={ref("link")}
      />
      {errors.form && (
        <p id={emptyId} className="text-sm font-semibold text-destructive">
          {t(`errors.${errors.form}`, { max: "" })}
        </p>
      )}
      <ActionButton type="submit" pending={pending}>
        {t("send")}
      </ActionButton>
    </form>
  );
}

function ReviewForm({
  submissionId,
  pending,
  run,
  draft: { comment = "" },
  setDraft,
}: DraftProps & {
  submissionId: string;
  pending: boolean;
  run: Run;
}) {
  const t = useTranslations("stepReview");
  const { errors, setErrors, ref } = useErrors();

  async function answer(decision: "approved" | "returned") {
    const change = async () => {
      const result = await reviewSubmission(submissionId, decision, comment);
      if (result.outcome === "ok") setDraft();
      return result;
    };
    setErrors((await run(change, decision)) ?? {});
  }

  return (
    <div className="grid gap-4">
      <Field
        label={t("comment")}
        hint={t("commentHint")}
        multiline
        max={maxLengths.comment}
        error={errors.comment}
        value={comment}
        onChange={(comment) => setDraft({ comment })}
        inputRef={ref("comment")}
      />
      <div className="flex flex-wrap gap-3">
        <ActionButton className="w-auto" pending={pending} onClick={() => answer("approved")}>
          {t("approve")}
        </ActionButton>
        <ActionButton className="w-auto" pending={pending} variant="outline" onClick={() => answer("returned")}>
          {t("return")}
        </ActionButton>
      </div>
    </div>
  );
}
