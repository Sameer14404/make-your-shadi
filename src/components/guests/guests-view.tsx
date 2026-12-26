"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { loginHref } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon } from "@/components/icons";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import {
  GUEST_SIDES,
  RSVP_STATUSES,
  type GuestEventOption,
  type GuestSide,
  type GuestView,
  type RsvpStatus,
  type RsvpSummary,
} from "@/modules/guests/schemas";
import type { PagePagination } from "@/server/http/responses";

import type { GuestEmailSummary } from "@/modules/guest-emails/schemas";

import { RSVP_PILL, SHORT_SIDE, partyText, rsvpText } from "./guest-format";
import {
  BatchBanner,
  type BulkRequest,
  EmailStrip,
  InvitationStatus,
  RemindDialog,
  type SendChoice,
  SendInvitationsDialog,
  SendMenu,
  SingleSendDialog,
  fetchEmailSummary,
  sendBulk,
  sendOneEmail,
  useEmailBatch,
} from "./guest-emails";
import { GuestPanel, type GuestPanelOutcome } from "./guest-panel";
import { ShareDialog, type ShareWedding, copyText, fetchInvitationLink } from "./share-dialog";

export type GuestFilters = { rsvpStatus: RsvpStatus | ""; eventId: string; side: GuestSide | "" };
export const NO_GUEST_FILTERS: GuestFilters = { rsvpStatus: "", eventId: "", side: "" };
export type GuestPage = { data: GuestView[]; pagination: PagePagination };

const RSVP_FILTER_LABEL: Record<RsvpStatus, string> = {
  ATTENDING: "Attending",
  PENDING: "Pending",
  NOT_ATTENDING: "Declined",
};
const PAGE_SIZE = 20;
const GRID =
  "lg:grid lg:grid-cols-[auto_minmax(0,2fr)_minmax(0,0.9fr)_minmax(0,0.6fr)_minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,1.2fr)_auto] lg:items-center lg:gap-4";

export function guestsQuery(
  query: string,
  filters: GuestFilters,
  page: number,
  failedOnly = false,
): string {
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
  if (failedOnly) params.set("emailFailed", "true");
  if (query.trim()) params.set("search", query.trim().slice(0, 120));
  if (filters.rsvpStatus) params.set("rsvpStatus", filters.rsvpStatus);
  if (filters.eventId) params.set("eventId", filters.eventId);
  if (filters.side) params.set("side", filters.side);
  return `/api/guests?${params.toString()}`;
}

/** Page numbers with gaps: 1 2 3 … 8. */
export function pageList(page: number, totalPages: number): (number | "gap")[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const shown = new Set([1, totalPages, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((n) => shown.add(n));
  if (page >= totalPages - 2)
    [totalPages - 3, totalPages - 2, totalPages - 1].forEach((n) => shown.add(n));
  const sorted = [...shown].filter((n) => n >= 1 && n <= totalPages).sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((n, i) => {
    // A gap of one page shows that page instead of "…".
    if (i > 0 && n - sorted[i - 1] === 2) out.push(n - 1);
    else if (i > 0 && n - sorted[i - 1] > 2) out.push("gap");
    out.push(n);
  });
  return out;
}

const NO_SELECTION: Map<string, GuestView> = new Map();

const filterCount = (f: GuestFilters) => [f.rsvpStatus, f.eventId, f.side].filter(Boolean).length;

/**
 * Guests & RSVP (Stitch "Guests & RSVP — …", PRD 9.7–9.9). The list is paged
 * on the server (DECISIONS #34); search and filters go to the API.
 */
export function GuestsView({
  initialPage,
  initialSummary,
  events,
  wedding,
  timeZone,
}: {
  initialPage: GuestPage;
  initialSummary: RsvpSummary;
  events: GuestEventOption[];
  wedding: ShareWedding;
  timeZone: string;
}) {
  const router = useRouter();
  const [page, setPage] = useState(initialPage);
  const [summary, setSummary] = useState(initialSummary);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<GuestFilters>(NO_GUEST_FILTERS);
  const [pageNumber, setPageNumber] = useState(1);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [panel, setPanel] = useState<{ guest?: GuestView } | null>(null);
  const [sharing, setSharing] = useState<GuestView | null>(null);
  const [deleting, setDeleting] = useState<GuestView | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [emailSummary, setEmailSummary] = useState<GuestEmailSummary | null>(null);
  // A selection belongs to the list it was made on: a new search, filter or page drops it.
  const [selection, setSelection] = useState<{ key: string; guests: Map<string, GuestView> }>({
    key: "",
    guests: new Map(),
  });
  const [selecting, setSelecting] = useState(false);
  const [failedOnly, setFailedOnly] = useState(false);
  const [emailing, setEmailing] = useState<
    | { kind: "invitations"; scope: "ALL_UNSENT" | "SELECTED" }
    | { kind: "reminders"; selectedOnly: boolean }
    | { kind: "one"; guest: GuestView; email: "invitation" | "reminder" }
    | null
  >(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const request = useRef(0);
  const firstLoad = useRef(true);

  const showToast = useCallback((text: string) => {
    clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const signedOut = useCallback(() => router.replace(loginHref("expired")), [router]);

  const load = useCallback(
    async (q: string, f: GuestFilters, p: number, failed: boolean) => {
      const id = ++request.current;
      setLoading(true);
      const [list, totals, emails] = await Promise.all([
        fetch(guestsQuery(q, f, p, failed), { cache: "no-store" }).catch(() => null),
        fetch("/api/guests/rsvp-summary", { cache: "no-store" }).catch(() => null),
        fetchEmailSummary(),
      ]);
      if (id !== request.current) return;
      setLoading(false);
      if (list?.status === 401) return signedOut();
      if (!list?.ok) return setLoadFailed(true);
      setLoadFailed(false);
      const next = (await list.json()) as GuestPage;
      if (id !== request.current) return;
      // A page that emptied (e.g. after a delete) steps back one.
      if (next.data.length === 0 && p > 1 && next.pagination.total > 0) {
        setPageNumber(p - 1);
        return;
      }
      setPage(next);
      if (emails) setEmailSummary(emails);
      if (totals?.ok) setSummary(((await totals.json()) as { data: RsvpSummary }).data);
    },
    [signedOut],
  );

  // Search waits for a pause in typing; filters and pages load at once.
  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    const timer = setTimeout(
      () => void load(query, filters, pageNumber, failedOnly),
      query ? 300 : 0,
    );
    return () => clearTimeout(timer);
  }, [query, filters, pageNumber, failedOnly, load]);

  // The email counts aren't part of the server-rendered page.
  useEffect(() => {
    void fetchEmailSummary().then((next) => next && setEmailSummary(next));
  }, []);

  const refresh = () => void load(query, filters, pageNumber, failedOnly);
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });
  const listKey = `${query}|${filters.rsvpStatus}|${filters.eventId}|${filters.side}|${pageNumber}|${failedOnly}`;
  const selected = selection.key === listKey ? selection.guests : NO_SELECTION;
  const setSelected = (
    next: Map<string, GuestView> | ((current: Map<string, GuestView>) => Map<string, GuestView>),
  ) =>
    setSelection((current) => {
      const base = current.key === listKey ? current.guests : NO_SELECTION;
      return { key: listKey, guests: typeof next === "function" ? next(base) : next };
    });
  const emailBatch = useEmailBatch(() => refreshRef.current());
  const changeFilters = (next: GuestFilters) => {
    setFilters(next);
    setFailedOnly(false);
    setPageNumber(1);
  };
  const clearAll = () => {
    setQuery("");
    changeFilters(NO_GUEST_FILTERS);
  };

  const toggleSelected = (guest: GuestView) =>
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(guest.id)) next.delete(guest.id);
      else next.set(guest.id, guest);
      return next;
    });
  const clearSelection = () => {
    setSelected(new Map());
    setSelecting(false);
  };

  function chooseSend(choice: SendChoice) {
    if (choice === "remind") setEmailing({ kind: "reminders", selectedOnly: false });
    else
      setEmailing({
        kind: "invitations",
        scope: choice === "selected" ? "SELECTED" : "ALL_UNSENT",
      });
  }

  async function runBulk(request: BulkRequest) {
    setEmailing(null);
    const outcome = await sendBulk(request);
    if (!outcome.ok) {
      if (outcome.signedOut) return signedOut();
      return showToast(outcome.message);
    }
    const created = outcome.result?.jobsCreated ?? 0;
    const word = request.kind === "invitations" ? "invitation" : "reminder";
    showToast(
      created ? `Sending ${created} ${created === 1 ? word : `${word}s`}…` : `No ${word}s to send`,
    );
    clearSelection();
    void emailBatch.refresh();
    refresh();
  }

  async function runOne(guest: GuestView, email: "invitation" | "reminder") {
    setEmailing(null);
    const outcome = await sendOneEmail(guest, email);
    if (!outcome.ok) {
      if (outcome.signedOut) return signedOut();
      showToast(outcome.message);
    } else {
      showToast(
        email === "invitation"
          ? `Invitation emailed to ${guest.name}`
          : `Reminder sent to ${guest.name}`,
      );
    }
    refresh();
  }

  async function retryFailed(batchId: string) {
    const response = await fetch(`/api/email-batches/${batchId}/retry-failed`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }).catch(() => null);
    if (response?.status === 401) return signedOut();
    if (!response?.ok) return showToast("Couldn't retry. Please try again.");
    showToast("Retrying the failed emails…");
    void emailBatch.refresh();
  }

  async function copyLink(guest: GuestView) {
    const url = await fetchInvitationLink(guest.id);
    if (!url) return setFailure({ kind: navigator.onLine === false ? "offline" : "server" });
    if (await copyText(url)) showToast("Invitation link copied");
    else setSharing(guest);
  }

  function panelDone(outcome: GuestPanelOutcome) {
    setPanel(null);
    if (outcome.kind === "signed-out") return signedOut();
    if (outcome.kind === "gone") {
      showToast("That guest was removed by someone else");
    } else {
      showToast(outcome.created ? `${outcome.guest.name} added` : "Guest saved");
    }
    refresh();
  }

  async function confirmDelete(guest: GuestView) {
    setDeleting(null);
    const outcome = await submitAuth<unknown>(
      `/api/guests/${guest.id}`,
      undefined,
      fetch,
      "DELETE",
    );
    if (!outcome.ok && outcome.kind === "invalid-credentials") return signedOut();
    if (!outcome.ok && outcome.kind !== "not-found") {
      return setFailure(
        outcome.kind === "conflict" || outcome.kind === "fields" ? { kind: "server" } : outcome,
      );
    }
    showToast(`${guest.name} removed`);
    refresh();
  }

  const searching = query.trim() !== "" || filterCount(filters) > 0;
  const { data: guests, pagination } = page;
  const pct = (n: number) =>
    summary.totalGuests ? `${Math.round((n / summary.totalGuests) * 100)}%` : "0%";
  const eventName = (id: string) => events.find((e) => e.id === id)?.name ?? "";

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-[32px] leading-10 font-semibold">Guests &amp; RSVP</h1>
          <p className="text-sm text-fg-secondary">
            Manage your guest list, share personal invitation links, and track replies.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {summary.totalGuests > 0 ? (
            <SendMenu summary={emailSummary} selectedCount={selected.size} onChoose={chooseSend} />
          ) : null}
          <button
            type="button"
            onClick={() => setPanel({})}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
          >
            <Icon name="personAdd" size={20} />
            Add guest
          </button>
        </div>
      </header>

      {failure ? <FailureBanner failure={failure} onDismiss={() => setFailure(null)} /> : null}

      {emailBatch.batch ? (
        <BatchBanner
          batch={emailBatch.batch}
          onDismiss={emailBatch.dismiss}
          onRetry={() => void retryFailed(emailBatch.batch!.batchId)}
          onViewFailed={() => {
            setQuery("");
            setFilters(NO_GUEST_FILTERS);
            setFailedOnly(true);
            setPageNumber(1);
          }}
        />
      ) : null}

      {summary.totalGuests === 0 && !loadFailed ? (
        <section className="flex flex-col items-center gap-4 rounded-xl border border-border bg-surface px-6 py-14 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
            <Icon name="groupAdd" size={28} />
          </span>
          <h2 className="font-heading text-2xl font-semibold">No guests yet</h2>
          <p className="max-w-md text-sm text-fg-secondary">
            Add your family and friends to generate their personal invitation links and track RSVPs
            for each event.
          </p>
          <button
            type="button"
            onClick={() => setPanel({})}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-medium text-on-primary hover:bg-primary-hover"
          >
            <Icon name="personAdd" size={20} />
            Add your first guest
          </button>
        </section>
      ) : (
        <>
          <section aria-label="RSVP summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat
              label="Total invited"
              icon="users"
              value={summary.totalPeopleInvited}
              note={`${summary.totalGuests} ${summary.totalGuests === 1 ? "invite" : "invites"}`}
            />
            <Stat
              label="Attending"
              chip="Confirmed"
              chipClass={RSVP_PILL.ATTENDING}
              value={summary.totalPeopleAttending}
              note={`${summary.attendingInvitations} ${summary.attendingInvitations === 1 ? "invite" : "invites"} · ${pct(summary.attendingInvitations)}`}
            />
            <Stat
              label="Pending"
              chip="Awaiting"
              chipClass={RSVP_PILL.PENDING}
              value={summary.pendingInvitations}
              note={`${summary.pendingInvitations === 1 ? "invite" : "invites"} · ${pct(summary.pendingInvitations)}`}
            />
            <Stat
              label="Declined"
              chip="Unable"
              chipClass={RSVP_PILL.NOT_ATTENDING}
              value={summary.notAttendingInvitations}
              note={`${summary.notAttendingInvitations === 1 ? "invite" : "invites"} · ${pct(summary.notAttendingInvitations)}`}
            />
          </section>

          {emailSummary ? (
            <EmailStrip
              summary={emailSummary}
              onEmailUnsent={() => setEmailing({ kind: "invitations", scope: "ALL_UNSENT" })}
            />
          ) : null}

          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-surface p-3">
            <div className="relative min-w-0 flex-1 lg:min-w-64">
              <Icon
                name="search"
                size={20}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-secondary"
              />
              <input
                type="search"
                aria-label="Search guests"
                value={query}
                maxLength={120}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPageNumber(1);
                }}
                placeholder="Search guests by name, email, or phone…"
                className="min-h-11 w-full rounded-lg border border-control-border bg-background pr-3 pl-10 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control-border bg-surface px-3 text-sm lg:hidden"
            >
              <Icon name="tune" size={18} />
              Filters
              {filterCount(filters) ? (
                <span className="rounded-full bg-primary px-1.5 text-xs text-on-primary">
                  {filterCount(filters)}
                </span>
              ) : null}
            </button>
            <div className="hidden items-center gap-2 lg:flex">
              <FilterSelect
                label="RSVP"
                any="All"
                value={filters.rsvpStatus}
                onChange={(v) =>
                  changeFilters({ ...filters, rsvpStatus: v as GuestFilters["rsvpStatus"] })
                }
                options={RSVP_STATUSES.map((s) => ({ value: s, label: RSVP_FILTER_LABEL[s] }))}
              />
              <FilterSelect
                label="Event"
                any="All events"
                value={filters.eventId}
                onChange={(v) => changeFilters({ ...filters, eventId: v })}
                options={events.map((e) => ({ value: e.id, label: e.name }))}
              />
              <FilterSelect
                label="Side"
                any="All sides"
                value={filters.side}
                onChange={(v) => changeFilters({ ...filters, side: v as GuestFilters["side"] })}
                options={GUEST_SIDES.map((s) => ({ value: s, label: SHORT_SIDE[s] }))}
              />
              {filterCount(filters) ? (
                <button
                  type="button"
                  onClick={() => changeFilters(NO_GUEST_FILTERS)}
                  className="min-h-11 px-2 text-sm font-medium text-primary hover:underline"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          </div>

          {failedOnly ? (
            <div className="flex items-center gap-2 text-sm">
              <span className="rounded-full bg-error-bg px-3 py-1 font-medium text-error-fg">
                Showing guests whose email failed
              </span>
              <button
                type="button"
                onClick={() => setFailedOnly(false)}
                className="min-h-10 px-2 font-medium text-primary hover:underline"
              >
                Show all guests
              </button>
            </div>
          ) : null}

          {selected.size > 0 ? (
            <div
              role="region"
              aria-label="Selected guests"
              className="sticky top-2 z-20 hidden items-center gap-2 rounded-xl border border-primary/30 bg-primary-tint px-4 py-2 shadow-sm lg:flex"
            >
              <span className="text-sm font-medium">{`${selected.size} selected`}</span>
              <span className="text-fg-secondary">·</span>
              <button
                type="button"
                onClick={() => setEmailing({ kind: "invitations", scope: "SELECTED" })}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium hover:bg-surface/70"
              >
                <Icon name="mail" size={18} />
                Email invitation
              </button>
              <button
                type="button"
                onClick={() => setEmailing({ kind: "reminders", selectedOnly: true })}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium hover:bg-surface/70"
              >
                <Icon name="schedule" size={18} />
                Send reminder
              </button>
              <button
                type="button"
                onClick={clearSelection}
                className="ml-auto min-h-10 rounded-lg px-3 text-sm font-medium text-primary hover:underline"
              >
                Clear
              </button>
            </div>
          ) : null}

          {loadFailed ? (
            <section
              role="alert"
              className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center"
            >
              <Icon name="cloudOff" size={32} className="text-primary" />
              <h2 className="font-heading text-xl font-semibold">
                Couldn&apos;t load your guest list
              </h2>
              <p className="max-w-md text-sm text-fg-secondary">
                Something went wrong while fetching your guests. Please check your connection and
                try again.
              </p>
              <button
                type="button"
                onClick={refresh}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium hover:bg-subtle"
              >
                <Icon name="refresh" size={18} />
                Try again
              </button>
            </section>
          ) : guests.length === 0 && !loading ? (
            <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
              <Icon name="personSearch" size={32} className="text-primary" />
              <h2 className="font-heading text-xl font-semibold">No guests match your filters</h2>
              <p className="max-w-md text-sm text-fg-secondary">
                {`${noMatchText(query, filters, eventName)} Try clearing your search or filters to see all ${summary.totalGuests} guests.`}
              </p>
              {searching ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-subtle"
                >
                  Clear all filters
                </button>
              ) : null}
            </section>
          ) : (
            <div
              aria-busy={loading}
              className={cn(
                "rounded-xl border border-border bg-surface transition-opacity",
                loading ? "opacity-60 delay-200" : "delay-0",
              )}
            >
              <div
                className={cn(
                  "hidden rounded-t-xl border-b border-border bg-subtle/60 px-4 py-2 text-xs font-medium text-fg-secondary",
                  GRID,
                )}
              >
                <span>
                  <input
                    type="checkbox"
                    aria-label="Select all guests on this page"
                    checked={guests.length > 0 && guests.every((g) => selected.has(g.id))}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked ? new Map(guests.map((g) => [g.id, g])) : new Map(),
                      )
                    }
                    className="pointer-events-auto size-4 accent-primary"
                  />
                </span>
                <span>Guest</span>
                <span>Side</span>
                <span>Party</span>
                <span>Events</span>
                <span>RSVP</span>
                <span>Invitation</span>
                <span className="text-right">Actions</span>
              </div>
              <div className="flex items-center justify-between border-b border-border px-4 py-2 lg:hidden">
                <span className="text-xs text-fg-secondary">
                  {selecting ? `${selected.size} selected` : `${pagination.total} guests`}
                </span>
                <button
                  type="button"
                  onClick={() => (selecting ? clearSelection() : setSelecting(true))}
                  className="min-h-10 px-2 text-sm font-medium text-primary"
                >
                  {selecting ? "Cancel" : "Select"}
                </button>
              </div>
              <ul aria-label="Guests" className="divide-y divide-border">
                {guests.map((guest) => (
                  <GuestRow
                    key={guest.id}
                    guest={guest}
                    activeEvents={events.length}
                    selecting={selecting}
                    selected={selected.has(guest.id)}
                    onSelect={() => toggleSelected(guest)}
                    onEmail={(email) => setEmailing({ kind: "one", guest, email })}
                    onDelete={() => setDeleting(guest)}
                    onEdit={() => setPanel({ guest })}
                    onCopy={() => void copyLink(guest)}
                    onShare={() => setSharing(guest)}
                  />
                ))}
              </ul>
              {pagination.total > 0 ? (
                <Pager pagination={pagination} loading={loading} onPage={(p) => setPageNumber(p)} />
              ) : null}
            </div>
          )}
        </>
      )}

      {selecting && selected.size > 0 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-border bg-surface px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.06)] lg:hidden">
          <button
            type="button"
            onClick={() => setEmailing({ kind: "invitations", scope: "SELECTED" })}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg bg-primary text-sm font-medium text-on-primary"
          >
            <Icon name="mail" size={18} />
            {`Email (${selected.size})`}
          </button>
          <button
            type="button"
            onClick={() => setEmailing({ kind: "reminders", selectedOnly: true })}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg border border-control-border text-sm font-medium"
          >
            <Icon name="schedule" size={18} />
            Remind
          </button>
          <button
            type="button"
            onClick={clearSelection}
            className="min-h-11 px-3 text-sm font-medium text-primary"
          >
            Clear
          </button>
        </div>
      ) : null}

      {emailing?.kind === "invitations" && emailSummary ? (
        <SendInvitationsDialog
          summary={emailSummary}
          selected={[...selected.values()]}
          initialScope={emailing.scope === "SELECTED" && selected.size ? "SELECTED" : "ALL_UNSENT"}
          onCancel={() => setEmailing(null)}
          onSend={(request) => void runBulk(request)}
        />
      ) : null}
      {emailing?.kind === "reminders" && emailSummary ? (
        <RemindDialog
          summary={emailSummary}
          selected={emailing.selectedOnly ? [...selected.values()] : null}
          onCancel={() => setEmailing(null)}
          onSend={(request) => void runBulk(request)}
        />
      ) : null}
      {emailing?.kind === "one" ? (
        <SingleSendDialog
          guest={emailing.guest}
          kind={emailing.email}
          onCancel={() => setEmailing(null)}
          onConfirm={() => void runOne(emailing.guest, emailing.email)}
        />
      ) : null}

      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4"
      >
        {toast ? (
          <div className="pointer-events-auto flex items-center gap-3 rounded-lg bg-fg px-4 py-3 text-sm text-background shadow-lg">
            <Icon name="check" size={18} />
            <span>{toast}</span>
          </div>
        ) : null}
      </div>

      {sheetOpen ? (
        <FilterSheet
          filters={filters}
          events={events}
          onApply={(next) => {
            changeFilters(next);
            setSheetOpen(false);
          }}
          onClose={() => setSheetOpen(false)}
        />
      ) : null}

      {panel ? (
        <GuestPanel
          key={panel.guest?.id ?? "add"}
          guest={panel.guest}
          events={events}
          timeZone={timeZone}
          onClose={() => setPanel(null)}
          onDone={panelDone}
          onDelete={(guest) => {
            setPanel(null);
            setDeleting(guest);
          }}
          onShare={(guest) => setSharing(guest)}
        />
      ) : null}

      {sharing ? (
        <ShareDialog
          guest={sharing}
          wedding={wedding}
          onClose={() => setSharing(null)}
          onCopied={() => showToast("Invitation link copied")}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title={`Remove ${deleting.name}?`}
          body={`Their personal invitation link will stop working immediately${
            deleting.rsvpStatus === "ATTENDING"
              ? `, and their RSVP reply (${deleting.attendingCount} attending) will be removed from your guest count`
              : ""
          }. This can't be undone.`}
          cancelLabel="Keep guest"
          confirmLabel="Remove guest"
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete(deleting)}
        />
      ) : null}
    </div>
  );
}

function noMatchText(query: string, filters: GuestFilters, eventName: (id: string) => string) {
  const parts: string[] = [];
  if (filters.rsvpStatus) parts.push(`${RSVP_FILTER_LABEL[filters.rsvpStatus]} RSVP`);
  if (filters.side) parts.push(SHORT_SIDE[filters.side]);
  if (filters.eventId) parts.push(eventName(filters.eventId));
  const q = query.trim();
  if (!q && parts.length === 0) return "Nothing matched.";
  return `Nothing matched${q ? ` “${q}”` : ""}${parts.length ? `${q ? " with" : ""} ${parts.join(", ")}` : ""}.`;
}

function Stat({
  label,
  value,
  note,
  icon,
  chip,
  chipClass,
}: {
  label: string;
  value: number;
  note: string;
  icon?: "users";
  chip?: string;
  chipClass?: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-fg-secondary">{label}</span>
        {icon ? <Icon name={icon} size={20} className="text-primary" /> : null}
        {chip ? (
          <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-medium", chipClass)}>
            {chip}
          </span>
        ) : null}
      </div>
      <span className="font-heading text-3xl font-semibold tabular-nums">{value}</span>
      <span className="text-xs text-fg-secondary">{note}</span>
    </div>
  );
}

function GuestRow({
  guest,
  activeEvents,
  selecting,
  selected,
  onSelect,
  onEmail,
  onDelete,
  onEdit,
  onCopy,
  onShare,
}: {
  guest: GuestView;
  activeEvents: number;
  selecting: boolean;
  selected: boolean;
  onSelect: () => void;
  onEmail: (kind: "invitation" | "reminder") => void;
  onDelete: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onShare: () => void;
}) {
  const events = guest.invitedEvents.filter((e) => !e.archivedAt);
  const contact = [guest.phone, guest.email].filter(Boolean).join(" · ");
  const allEvents = activeEvents > 1 && events.length === activeEvents;
  return (
    <li
      className={cn(
        "relative flex gap-3 px-4 py-4 last:rounded-b-xl",
        selected && "bg-primary-tint/40",
        GRID,
      )}
    >
      <span className={cn("pt-0.5 lg:block lg:pt-0", selecting ? "block" : "hidden")}>
        <input
          type="checkbox"
          checked={selected}
          onChange={onSelect}
          aria-label={`Select ${guest.name}`}
          className="size-5 accent-primary lg:size-4"
        />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 lg:contents">
        <div className="min-w-0 pr-10 lg:pr-0">
          <button
            type="button"
            onClick={onEdit}
            className="block w-full min-w-0 text-left font-medium hover:text-primary hover:underline"
          >
            <span className="sr-only">Edit </span>
            {guest.name}
          </button>
          {contact ? <p className="truncate text-xs text-fg-secondary">{contact}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:contents">
          <span className="text-sm text-fg-secondary">
            {guest.side ? SHORT_SIDE[guest.side] : "—"}
          </span>
          <span className="text-sm tabular-nums">
            <span className="lg:hidden">Party: </span>
            {partyText(guest)}
          </span>
          <div className="flex flex-wrap gap-1">
            {events.length === 0 ? (
              <span className="text-xs text-fg-secondary">No events yet</span>
            ) : allEvents ? (
              <EventChip>{`All ${events.length} events`}</EventChip>
            ) : (
              <>
                {events.slice(0, 3).map((e) => (
                  <EventChip key={e.id}>{e.name}</EventChip>
                ))}
                {events.length > 3 ? <EventChip>{`+${events.length - 3}`}</EventChip> : null}
              </>
            )}
          </div>
          <span
            className={cn(
              "w-fit rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
              RSVP_PILL[guest.rsvpStatus],
            )}
            title={guest.rsvpMessage ?? undefined}
          >
            {rsvpText(guest)}
          </span>
        </div>
        <div className="lg:contents">
          <span className="lg:hidden">
            <InvitationStatus guest={guest} compact />
          </span>
          <span className="hidden lg:block">
            <InvitationStatus guest={guest} />
          </span>
        </div>
        <div className="flex items-center gap-2 lg:justify-end">
          <button
            type="button"
            onClick={onCopy}
            aria-label={`Copy link for ${guest.name}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-subtle"
          >
            <Icon name="copy" size={16} />
            <span className="lg:hidden xl:inline">Copy link</span>
          </button>
          <button
            type="button"
            onClick={onShare}
            aria-label={`Share on WhatsApp with ${guest.name}`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-primary-tint px-3 text-xs font-medium text-fg hover:bg-primary-tint/70"
          >
            <Icon name="chat" size={16} className="text-primary" />
            WhatsApp
          </button>
          <span className="absolute top-3 right-2 lg:static">
            <GuestMenu guest={guest} onEmail={onEmail} onEdit={onEdit} onDelete={onDelete} />
          </span>
        </div>
      </div>
    </li>
  );
}

const menuItem =
  "flex min-h-11 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-subtle";

/** The row's "⋯" menu: email, remind, edit, delete (Stitch "Guests — Invite Menus"). */
function GuestMenu({
  guest,
  onEmail,
  onEdit,
  onDelete,
}: {
  guest: GuestView;
  onEmail: (kind: "invitation" | "reminder") => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const rect = ref.current?.getBoundingClientRect();
    if (rect) setUp(window.innerHeight - rect.bottom < 230 && rect.top > 230);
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
  const act = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };
  const canRemind = Boolean(guest.email) && guest.rsvpStatus === "PENDING";
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions for ${guest.name}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex size-10 items-center justify-center rounded-full text-fg-secondary hover:bg-subtle hover:text-fg"
      >
        <Icon name="more" size={22} />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={`Actions for ${guest.name}`}
          className={cn(
            "absolute right-0 z-30 flex w-56 flex-col rounded-lg border border-control-border bg-surface p-1 shadow-xl ring-1 ring-fg/5",
            up ? "bottom-full mb-1" : "top-full mt-1",
          )}
        >
          {guest.email ? (
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              onClick={act(() => onEmail("invitation"))}
            >
              <Icon name="send" size={18} />
              {guest.invitationSentAt ? "Resend invitation" : "Email invitation"}
            </button>
          ) : (
            <span className="px-3 py-2 text-xs text-fg-secondary">
              Add an email address to send an invitation.
            </span>
          )}
          {canRemind ? (
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              onClick={act(() => onEmail("reminder"))}
            >
              <Icon name="schedule" size={18} />
              Send RSVP reminder
            </button>
          ) : null}
          <button type="button" role="menuitem" className={menuItem} onClick={act(onEdit)}>
            <Icon name="edit" size={18} />
            Edit guest
          </button>
          <button
            type="button"
            role="menuitem"
            className={cn(menuItem, "text-error-fg")}
            onClick={act(onDelete)}
          >
            <Icon name="delete" size={18} />
            Delete guest
          </button>
        </div>
      ) : null}
    </div>
  );
}

function EventChip({ children }: { children: string }) {
  return (
    <span className="rounded-md bg-primary-tint px-2 py-0.5 text-xs whitespace-nowrap text-fg">
      {children}
    </span>
  );
}

function Pager({
  pagination,
  loading,
  onPage,
}: {
  pagination: PagePagination;
  loading: boolean;
  onPage: (page: number) => void;
}) {
  const { page, limit, total, totalPages } = pagination;
  const from = (page - 1) * limit + 1;
  const to = Math.min(total, page * limit);
  return (
    <nav
      aria-label="Guest list pages"
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm"
    >
      <span className="flex items-center gap-2 text-fg-secondary">
        {`Showing ${from}–${to} of ${total}`}
        {loading ? <Spinner size="sm" label="Loading" /> : null}
      </span>
      {totalPages > 1 ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 hover:bg-subtle disabled:opacity-40"
          >
            <Icon name="arrowLeft" size={16} />
            Previous
          </button>
          <span className="hidden items-center gap-1 sm:flex">
            {pageList(page, totalPages).map((item, i) =>
              item === "gap" ? (
                <span key={`gap-${i}`} className="px-1 text-fg-secondary">
                  …
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  aria-current={item === page ? "page" : undefined}
                  onClick={() => onPage(item)}
                  className={cn(
                    "min-h-10 min-w-10 rounded-lg tabular-nums",
                    item === page ? "bg-primary text-on-primary" : "hover:bg-subtle",
                  )}
                >
                  {item}
                </button>
              ),
            )}
          </span>
          <span className="px-2 text-fg-secondary sm:hidden">{`Page ${page} of ${totalPages}`}</span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPage(page + 1)}
            className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 hover:bg-subtle disabled:opacity-40"
          >
            Next
            <Icon name="arrowRight" size={16} />
          </button>
        </div>
      ) : null}
    </nav>
  );
}

function FilterSelect({
  label,
  any,
  value,
  onChange,
  options,
}: {
  label: string;
  any: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <FilterDropdown
      label={label}
      ariaLabel={`Filter by ${label}`}
      any={any}
      value={value}
      onChange={onChange}
      options={options}
      className="w-44"
    />
  );
}

function FilterSheet({
  filters,
  events,
  onApply,
  onClose,
}: {
  filters: GuestFilters;
  events: GuestEventOption[];
  onApply: (filters: GuestFilters) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button")?.focus();
  }, []);
  const groups: {
    key: keyof GuestFilters;
    label: string;
    any: string;
    options: { value: string; label: string }[];
  }[] = [
    {
      key: "rsvpStatus",
      label: "RSVP",
      any: "All",
      options: RSVP_STATUSES.map((s) => ({ value: s, label: RSVP_FILTER_LABEL[s] })),
    },
    {
      key: "eventId",
      label: "Event",
      any: "All events",
      options: events.map((e) => ({ value: e.id, label: e.name })),
    },
    {
      key: "side",
      label: "Side",
      any: "All sides",
      options: GUEST_SIDES.map((s) => ({ value: s, label: SHORT_SIDE[s] })),
    },
  ];
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div className="absolute inset-0 bg-fg/40" aria-hidden="true" onClick={onClose} />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="guest-filter-title"
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
        className="absolute inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-2xl bg-surface"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-3">
          <h2 id="guest-filter-title" className="font-heading text-xl font-semibold">
            Filter guests
          </h2>
          <button
            type="button"
            onClick={() => setDraft(NO_GUEST_FILTERS)}
            className="min-h-11 px-2 text-sm font-medium text-primary"
          >
            Reset all
          </button>
        </div>
        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4">
          {groups.map((group) => (
            <fieldset key={group.key} className="flex flex-col gap-2">
              <legend className="mb-2 text-xs font-medium text-fg-secondary">{group.label}</legend>
              <div className="flex flex-wrap gap-2">
                {[{ value: "", label: group.any }, ...group.options].map((option) => {
                  const selected = draft[group.key] === option.value;
                  return (
                    <button
                      key={option.value || "any"}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setDraft((d) => ({ ...d, [group.key]: option.value }))}
                      className={cn(
                        "inline-flex min-h-10 items-center rounded-full border px-3 text-sm",
                        selected
                          ? "border-primary bg-primary-tint font-medium"
                          : "border-border text-fg-secondary",
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
        <div className="flex gap-3 border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-tap flex-1 items-center justify-center rounded-lg border border-border text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply(draft)}
            className="inline-flex min-h-tap flex-1 items-center justify-center rounded-lg bg-primary text-sm font-medium text-on-primary"
          >
            Show guests
          </button>
        </div>
      </div>
    </div>
  );
}

export function GuestsSkeleton() {
  return (
    <div
      className="mx-auto flex w-full max-w-6xl animate-pulse flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
      aria-busy="true"
    >
      <span className="sr-only">Loading guests…</span>
      <div className="h-10 w-56 rounded-lg bg-subtle" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="h-24 rounded-xl bg-subtle" />
        ))}
      </div>
      <div className="h-16 rounded-xl bg-subtle" />
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4, 5].map((row) => (
          <div key={row} className="h-16 rounded-lg bg-subtle" />
        ))}
      </div>
    </div>
  );
}
