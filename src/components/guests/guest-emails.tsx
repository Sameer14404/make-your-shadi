"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Icon } from "@/components/icons";
import { useMenuPlacement } from "@/components/tasks/task-row";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { cn } from "@/lib/cn";
import type {
  BulkSendResult,
  EmailBatchStatus,
  GuestEmailSummary,
} from "@/modules/guest-emails/schemas";
import type { GuestView } from "@/modules/guests/schemas";

/**
 * Email invitations and RSVP reminders on the Guests page (Stitch
 * "Guests — Invite Menus / Email Invitations Dialog / Send Reminders /
 * Sending Progress …", DECISIONS #38).
 */

export const PERSONAL_NOTE_MAX = 300;

/** What a send call ended in, for the page to show. */
export type SendOutcome =
  { ok: true; result?: BulkSendResult } | { ok: false; signedOut?: boolean; message: string };

const GENERIC_FAILURE = "Couldn't send the email. Please try again.";

async function post(url: string, body: unknown): Promise<SendOutcome & { data?: unknown }> {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) return { ok: false, message: GENERIC_FAILURE };
  if (response.status === 401) return { ok: false, signedOut: true, message: "" };
  const json = (await response.json().catch(() => null)) as {
    data?: unknown;
    error?: { message?: string };
  } | null;
  if (!response.ok) {
    // 4xx messages are written for people (no email, already replied, daily limit…).
    const message =
      response.status < 500 && json?.error?.message ? json.error.message : GENERIC_FAILURE;
    return { ok: false, message };
  }
  return { ok: true, data: json?.data };
}

export async function sendOneEmail(
  guest: GuestView,
  kind: "invitation" | "reminder",
): Promise<SendOutcome> {
  const url =
    kind === "invitation"
      ? `/api/guests/${guest.id}/send-invitation`
      : `/api/guests/${guest.id}/send-reminder`;
  return post(url, {});
}

export type BulkRequest =
  | { kind: "invitations"; scope: "ALL_UNSENT" | "ALL_PENDING_RSVP"; note: string }
  | { kind: "invitations"; scope: "SELECTED"; guestIds: string[]; note: string }
  | { kind: "reminders"; scope: "ALL_PENDING_RSVP" }
  | { kind: "reminders"; scope: "SELECTED"; guestIds: string[] };

export async function sendBulk(request: BulkRequest): Promise<SendOutcome> {
  const { kind, ...body } = request;
  const payload =
    "note" in body ? { ...body, note: body.note.trim() || undefined } : (body as object);
  const outcome = await post(`/api/guests/actions/send-${kind}`, payload);
  return outcome.ok ? { ok: true, result: outcome.data as BulkSendResult } : outcome;
}

export async function fetchEmailSummary(): Promise<GuestEmailSummary | null> {
  try {
    const response = await fetch("/api/guests/email-summary", { cache: "no-store" });
    if (!response?.ok) return null;
    return ((await response.json()) as { data: GuestEmailSummary }).data;
  } catch {
    return null;
  }
}

/* ---------- Row status ---------- */

const shortDate = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(iso));

/** "Emailed 2 Feb" / "Not sent" / "No email" / "Failed — retry", plus reminders. */
export function InvitationStatus({ guest, compact }: { guest: GuestView; compact?: boolean }) {
  const reminded = guest.lastReminderSentAt
    ? `Reminded ${shortDate(guest.lastReminderSentAt)} · ${guest.reminderCount}×`
    : null;
  let main;
  if (!guest.email) {
    main = (
      <span
        className="inline-flex items-center gap-1 text-xs text-fg-secondary/80"
        title="Add an email address to send this guest an invitation"
      >
        <Icon name="info" size={14} />
        No email
      </span>
    );
  } else if (guest.emailFailedAt) {
    main = (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-error-fg">
        <Icon name="error" size={14} />
        Failed — retry
      </span>
    );
  } else if (guest.invitationSentAt) {
    main = (
      <span className="inline-flex items-center gap-1 text-xs text-done-fg">
        <Icon name="mail" size={14} />
        {`Emailed ${shortDate(guest.invitationSentAt)}`}
      </span>
    );
  } else {
    main = <span className="text-xs text-fg-secondary">Not sent</span>;
  }
  return (
    <span className={cn("flex min-w-0", compact ? "flex-wrap items-center gap-x-2" : "flex-col")}>
      {main}
      {reminded ? (
        <span className="text-[11px] text-fg-secondary">
          {compact ? "· " : ""}
          {reminded}
        </span>
      ) : null}
    </span>
  );
}

/* ---------- Summary strip ---------- */

export function EmailStrip({
  summary,
  onEmailUnsent,
}: {
  summary: GuestEmailSummary;
  onEmailUnsent: () => void;
}) {
  const withEmail = summary.totalGuests - summary.noEmail;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm">
      <Icon name="mail" size={18} className="text-primary" />
      <span className="font-medium">{`Invitations emailed: ${summary.emailed} of ${withEmail}`}</span>
      <span className="text-fg-secondary">
        {`· ${summary.notSent} not sent · ${summary.noEmail} ${summary.noEmail === 1 ? "has" : "have"} no email`}
      </span>
      {summary.notSent > 0 ? (
        <button
          type="button"
          onClick={onEmailUnsent}
          className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary-tint"
        >
          <Icon name="send" size={16} />
          {`Email unsent (${summary.notSent})`}
        </button>
      ) : null}
    </div>
  );
}

/* ---------- "Send invitations" menu ---------- */

export type SendChoice = "unsent" | "remind" | "selected";

export function SendMenu({
  summary,
  selectedCount,
  onChoose,
}: {
  summary: GuestEmailSummary | null;
  selectedCount: number;
  onChoose: (choice: SendChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  // Opens toward whichever side has room (the button is on the left on phones).
  const { alignRight } = useMenuPlacement(open, ref, 0, 288);

  const choose = (choice: SendChoice) => {
    setOpen(false);
    onChoose(choice);
  };
  const item =
    "flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Send invitations"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control-border bg-surface px-3 text-sm font-medium hover:bg-subtle"
      >
        <Icon name="mail" size={20} />
        <span>Send invitations</span>
        <Icon
          name="expand"
          size={18}
          className={cn("transition-transform", open && "rotate-180")}
        />
      </button>
      {open ? (
        <div
          role="menu"
          className={cn(
            "absolute top-full z-30 mt-1 flex w-72 max-w-[calc(100vw-2rem)] flex-col",
            alignRight ? "right-0" : "left-0",
            " rounded-lg border border-control-border bg-surface p-1 shadow-xl ring-1 ring-fg/5",
          )}
        >
          <button type="button" role="menuitem" className={item} onClick={() => choose("unsent")}>
            <Icon name="send" size={18} className="text-primary" />
            <span className="flex-1">Email everyone not yet invited</span>
            <span className="text-fg-secondary tabular-nums">
              {summary ? `(${summary.notSent})` : ""}
            </span>
          </button>
          <button type="button" role="menuitem" className={item} onClick={() => choose("remind")}>
            <Icon name="schedule" size={18} className="text-primary" />
            <span className="flex-1">Remind pending guests</span>
            <span className="text-fg-secondary tabular-nums">
              {summary ? `(${summary.pendingWithEmail})` : ""}
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            disabled={selectedCount === 0}
            onClick={() => choose("selected")}
          >
            <Icon name="selectBox" size={18} className="text-primary" />
            <span className="flex-1">
              {selectedCount
                ? `Email selected guests (${selectedCount})`
                : "Email selected guests…"}
            </span>
          </button>
          {selectedCount === 0 ? (
            <p className="px-3 pb-2 text-xs text-fg-secondary">
              Tick guests in the list to email them.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* ---------- Preview ---------- */

export function PreviewLink({ type }: { type: "INVITATION" | "REMINDER" }) {
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const [failed, setFailed] = useState(false);

  async function open() {
    setFailed(false);
    const response = await fetch(`/api/guests/email-preview?type=${type}`, {
      cache: "no-store",
    }).catch(() => null);
    if (!response?.ok) return setFailed(true);
    setPreview(((await response.json()) as { data: { subject: string; html: string } }).data);
  }

  return (
    <>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-subtle/50 px-3 py-2.5">
        <div className="min-w-0">
          <p className="text-xs text-fg-secondary">Preview</p>
          <p className="truncate text-sm font-medium">
            {type === "INVITATION"
              ? "You're invited: personal RSVP link"
              : "Reminder: please reply"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void open()}
          className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary-tint"
        >
          Open full preview
          <Icon name="external" size={16} />
        </button>
      </div>
      {failed ? <p className="text-xs text-error-fg">Couldn&apos;t load the preview.</p> : null}
      {preview ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-fg/40 p-4"
          onKeyDown={(event) => event.key === "Escape" && setPreview(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Email preview"
            className="flex h-full max-h-[760px] w-full max-w-[680px] flex-col overflow-hidden rounded-xl border border-border bg-surface"
          >
            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
              <p className="min-w-0 flex-1 truncate text-sm">
                <span className="text-fg-secondary">Subject: </span>
                {preview.subject}
              </p>
              <button
                type="button"
                autoFocus
                onClick={() => setPreview(null)}
                aria-label="Close preview"
                className="inline-flex size-10 items-center justify-center rounded-lg hover:bg-subtle"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            {/* Sandboxed: the preview can't run scripts or reach the page. */}
            <iframe
              title="Email preview"
              sandbox=""
              srcDoc={preview.html}
              className="flex-1 bg-background"
            />
          </div>
        </div>
      ) : null}
    </>
  );
}

/* ---------- Dialogs ---------- */

function NoteField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between text-sm font-medium">
        Personal note (optional)
        <span className="text-xs font-normal text-fg-secondary tabular-nums">
          {`${value.length} / ${PERSONAL_NOTE_MAX}`}
        </span>
      </span>
      <textarea
        value={value}
        maxLength={PERSONAL_NOTE_MAX}
        rows={3}
        onChange={(event) => onChange(event.target.value)}
        placeholder="We'd love to celebrate with you…"
        className="rounded-lg border border-control-border bg-surface px-3 py-2 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
      />
    </label>
  );
}

function Note({ children }: { children: string }) {
  return (
    <p className="flex gap-2 rounded-lg bg-pending-bg/60 px-3 py-2.5 text-sm text-fg">
      <Icon name="info" size={18} className="mt-0.5 shrink-0 text-pending-fg" />
      {children}
    </p>
  );
}

type Scope = "ALL_UNSENT" | "ALL_PENDING_RSVP" | "SELECTED";

export function SendInvitationsDialog({
  summary,
  selected,
  initialScope,
  onCancel,
  onSend,
}: {
  summary: GuestEmailSummary;
  selected: GuestView[];
  initialScope: Scope;
  onCancel: () => void;
  onSend: (request: BulkRequest) => void;
}) {
  const [scope, setScope] = useState<Scope>(initialScope);
  const [note, setNote] = useState("");
  const selectedWithEmail = selected.filter((g) => g.email).length;
  const counts: Record<Scope, number> = {
    ALL_UNSENT: summary.notSent,
    ALL_PENDING_RSVP: summary.pendingWithEmail,
    SELECTED: selectedWithEmail,
  };
  const options: Array<{ value: Scope; label: string; count: number; disabled: boolean }> = [
    {
      value: "ALL_UNSENT",
      label: "Everyone not yet invited",
      count: summary.notSent,
      disabled: false,
    },
    {
      value: "ALL_PENDING_RSVP",
      label: "All pending guests",
      count: summary.pendingWithEmail,
      disabled: false,
    },
    {
      value: "SELECTED",
      label: "Selected guests",
      count: selectedWithEmail,
      disabled: selected.length === 0,
    },
  ];
  const skipped = scope === "SELECTED" ? selected.length - selectedWithEmail : summary.noEmail;
  const total = counts[scope];

  if (summary.notSent === 0 && summary.pendingWithEmail === 0 && selected.length === 0) {
    return (
      <ConfirmDialog
        title="Everyone with an email has already been invited."
        body="You can still resend an invitation from a guest's menu, or share links on WhatsApp for guests without an email."
        cancelLabel="Close"
        confirmLabel="Close"
        onCancel={onCancel}
        onConfirm={onCancel}
      />
    );
  }

  return (
    <ConfirmDialog
      wide
      title="Email invitations"
      body="Each guest gets their own personal RSVP link."
      cancelLabel="Cancel"
      confirmLabel={total ? `Send ${total} ${total === 1 ? "email" : "emails"}` : "Nobody to email"}
      confirmDisabled={total === 0}
      onCancel={onCancel}
      onConfirm={() =>
        onSend(
          scope === "SELECTED"
            ? { kind: "invitations", scope, guestIds: selected.map((g) => g.id), note }
            : { kind: "invitations", scope, note },
        )
      }
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Choose who receives this email</legend>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border px-3",
              scope === option.value ? "border-primary bg-primary-tint/60" : "border-border",
              option.disabled && "cursor-not-allowed opacity-50",
            )}
          >
            <input
              type="radio"
              name="send-scope"
              value={option.value}
              checked={scope === option.value}
              disabled={option.disabled}
              onChange={() => setScope(option.value)}
              className="size-4 accent-primary"
            />
            <span className="flex-1 text-sm font-medium">{option.label}</span>
            <span className="text-sm text-fg-secondary tabular-nums">
              {`${option.count} ${option.count === 1 ? "guest" : "guests"}`}
            </span>
          </label>
        ))}
      </fieldset>
      {skipped > 0 ? (
        <Note>
          {`${skipped} ${skipped === 1 ? "guest has" : "guests have"} no email address and will be skipped. You can still share their link on WhatsApp.`}
        </Note>
      ) : null}
      {summary.dailyLimitReached ? (
        <Note>Today&apos;s email limit has been reached, so sending will start tomorrow.</Note>
      ) : null}
      <PreviewLink type="INVITATION" />
      <NoteField value={note} onChange={setNote} />
    </ConfirmDialog>
  );
}

export function RemindDialog({
  summary,
  selected,
  onCancel,
  onSend,
}: {
  summary: GuestEmailSummary;
  /** Remind only these (from the selection bar); otherwise all pending guests. */
  selected: GuestView[] | null;
  onCancel: () => void;
  onSend: (request: BulkRequest) => void;
}) {
  const [day] = useState(() => Date.now() - 24 * 3_600_000);
  const pool = selected ? selected.filter((g) => g.rsvpStatus === "PENDING") : null;
  const pending = pool ? pool.length : summary.pending;
  const withEmail = pool ? pool.filter((g) => g.email).length : summary.pendingWithEmail;
  const recent = pool
    ? pool.filter(
        (g) => g.email && g.lastReminderSentAt && new Date(g.lastReminderSentAt).getTime() >= day,
      ).length
    : summary.remindedRecently;
  const toSend = withEmail - recent;

  return (
    <ConfirmDialog
      wide
      title="Send RSVP reminders"
      body="A gentle nudge to guests who haven't replied yet."
      cancelLabel="Cancel"
      confirmLabel={
        toSend > 0
          ? `Send ${toSend} ${toSend === 1 ? "reminder" : "reminders"}`
          : "Nobody to remind"
      }
      confirmDisabled={toSend <= 0}
      onCancel={onCancel}
      onConfirm={() =>
        onSend(
          pool
            ? { kind: "reminders", scope: "SELECTED", guestIds: pool.map((g) => g.id) }
            : { kind: "reminders", scope: "ALL_PENDING_RSVP" },
        )
      }
    >
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Icon name="schedule" size={18} className="text-primary" />
          {`${pending} pending ${pending === 1 ? "guest" : "guests"} · ${withEmail} ${withEmail === 1 ? "has" : "have"} an email`}
        </p>
        {recent > 0 ? (
          <p className="pl-7 text-xs text-fg-secondary">
            {`${recent} ${recent === 1 ? "was" : "were"} reminded in the last 24 hours and will be skipped.`}
          </p>
        ) : null}
      </div>
      {summary.dailyLimitReached ? (
        <Note>Today&apos;s email limit has been reached, so sending will start tomorrow.</Note>
      ) : null}
      <PreviewLink type="REMINDER" />
    </ConfirmDialog>
  );
}

const dayMonth = (iso: string) =>
  new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(iso));

export function SingleSendDialog({
  guest,
  kind,
  onCancel,
  onConfirm,
}: {
  guest: GuestView;
  kind: "invitation" | "reminder";
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (kind === "reminder") {
    return (
      <ConfirmDialog
        title={`Send a reminder to ${guest.name}?`}
        body={
          guest.lastReminderSentAt
            ? `Last reminded ${dayMonth(guest.lastReminderSentAt)} (${guest.reminderCount} ${guest.reminderCount === 1 ? "reminder" : "reminders"} sent).`
            : `They'll get a gentle reminder at ${guest.email} with their personal RSVP link.`
        }
        cancelLabel="Cancel"
        confirmLabel="Send reminder"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    );
  }
  const resend = Boolean(guest.invitationSentAt);
  return (
    <ConfirmDialog
      title={
        resend ? `Resend invitation to ${guest.name}?` : `Email the invitation to ${guest.name}?`
      }
      body={
        resend
          ? `Last emailed ${dayMonth(guest.invitationSentAt!)}. They'll get the same personal link again.`
          : `It goes to ${guest.email} with their personal RSVP link.`
      }
      cancelLabel="Cancel"
      confirmLabel={resend ? "Resend" : "Send invitation"}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}

/* ---------- Progress banner ---------- */

const KIND_WORD = { GUEST_INVITATION: "invitations", RSVP_REMINDER: "reminders" } as const;

/** Watches the newest batch, polling while it's sending (Stitch "Sending Progress"). */
export function useEmailBatch(onFinished: () => void) {
  const [batch, setBatch] = useState<EmailBatchStatus | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const finishedRef = useRef(onFinished);
  const lastRef = useRef<EmailBatchStatus | null>(null);
  const loadedRef = useRef(false);
  useEffect(() => {
    finishedRef.current = onFinished;
  });

  const refresh = useCallback(async () => {
    let next: EmailBatchStatus | null;
    try {
      const response = await fetch("/api/email-batches/latest", { cache: "no-store" });
      if (!response?.ok) return;
      next = ((await response.json()) as { data: EmailBatchStatus | null }).data;
    } catch {
      return;
    }
    // Reload the list whenever more emails have gone out or the batch finished.
    const previous = lastRef.current;
    lastRef.current = next;
    const changed =
      previous?.batchId !== next?.batchId ||
      next?.sent !== previous?.sent ||
      next?.failed !== previous?.failed ||
      next?.done !== previous?.done;
    // The first look on page load needs no reload: the list is already fresh.
    if (loadedRef.current && next && changed) {
      finishedRef.current();
    }
    loadedRef.current = true;
    setBatch(next);
  }, []);

  // First look once the page has mounted.
  useEffect(() => {
    const timer = setTimeout(() => void refresh(), 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  const sending = Boolean(batch && !batch.done && !batch.dailyLimitReached);
  useEffect(() => {
    if (!sending) return;
    const timer = setInterval(() => void refresh(), 5000);
    return () => clearInterval(timer);
  }, [sending, refresh]);

  const visible = batch && batch.batchId !== dismissed ? batch : null;
  return {
    batch: visible,
    refresh,
    dismiss: () => batch && setDismissed(batch.batchId),
  };
}

export function BatchBanner({
  batch,
  onDismiss,
  onRetry,
  onViewFailed,
}: {
  batch: EmailBatchStatus;
  onDismiss: () => void;
  onRetry: () => void;
  onViewFailed: () => void;
}) {
  const word = KIND_WORD[batch.type];
  const toSend = batch.total - batch.cancelled;
  if (!batch.done) {
    const pct = toSend ? Math.round((batch.sent / toSend) * 100) : 0;
    return (
      <section
        role="status"
        className="flex flex-col gap-2 rounded-xl border border-border bg-surface px-4 py-3"
      >
        <div className="flex items-center gap-3">
          <Icon name="send" size={20} className="text-primary" />
          <p className="flex-1 text-sm font-medium">
            {batch.dailyLimitReached
              ? `Daily email limit reached: ${batch.sent} of ${toSend} ${word} sent. Sending continues tomorrow.`
              : `Sending ${word}… ${batch.sent} of ${toSend} sent`}
          </p>
          <span className="text-sm text-fg-secondary tabular-nums">{`${pct}%`}</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-primary-tint">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-xs text-fg-secondary">
          You can leave this page; sending continues in the background.
        </p>
      </section>
    );
  }
  if (batch.failed > 0) {
    return (
      <section
        role="alert"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-error-fg/20 bg-error-bg px-4 py-3"
      >
        <Icon name="error" size={20} className="text-error-fg" />
        <p className="flex-1 text-sm font-medium">
          {`${batch.sent} sent · ${batch.failed} couldn't be delivered.`}
        </p>
        <button
          type="button"
          onClick={onViewFailed}
          className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium hover:bg-surface/60"
        >
          View guests
        </button>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-primary px-3 text-sm font-medium text-on-primary hover:bg-primary-hover"
        >
          <Icon name="refresh" size={16} />
          Retry failed
        </button>
      </section>
    );
  }
  return (
    <section
      role="status"
      className="flex items-center gap-3 rounded-xl border border-done-fg/20 bg-done-bg px-4 py-3"
    >
      <Icon name="check" size={20} className="text-done-fg" />
      <p className="flex-1 text-sm font-medium">
        {batch.sent === 1
          ? `1 ${word.slice(0, -1)} was sent.`
          : `All ${batch.sent} ${word} were sent.`}
      </p>
      <button
        type="button"
        onClick={onDismiss}
        className="min-h-10 rounded-lg px-3 text-sm font-medium text-done-fg hover:underline"
      >
        Dismiss
      </button>
    </section>
  );
}
