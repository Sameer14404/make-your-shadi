"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { loginHref } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon } from "@/components/icons";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { useDismiss, useMenuPlacement, menuItem, menuPanel } from "@/components/tasks/task-row";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { cn } from "@/lib/cn";
import { formatInrFromPaise } from "@/lib/format/inr";
import {
  CATEGORY_LABELS,
  EXPENSE_PAGE_DEFAULT,
  type ExpenseCategory,
  type ExpenseEventOption,
  type ExpenseVendorOption,
  type ExpenseSummary,
  type ExpenseView,
} from "@/modules/expenses/schemas";

import {
  CATEGORY_ICONS,
  CATEGORY_OPTIONS,
  DATE_RANGE_OPTIONS,
  type DateRange,
  type ExpenseFilters,
  NO_FILTERS,
  activeFilterCount,
  filterQuery,
  firstName,
  formatExpenseDate,
  initials,
  shareOf,
} from "./expense-format";
import { ExpensePanel, type ExpensePanelOutcome } from "./expense-panel";

/** Categories shown before "+ N more" in the breakdown. */
const TOP_CATEGORIES = 6;

/** Columns of the desktop list (Stitch "Expenses — Default (Desktop)"). */
const GRID =
  "lg:grid lg:grid-cols-[112px_minmax(0,2.2fr)_minmax(0,1.1fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,1fr)_44px] lg:items-center lg:gap-3";

type ListPage = { data: ExpenseView[]; total: number };
type Panel = { expense?: ExpenseView } | null;

/**
 * The Expenses page (PRD 9.15; Stitch "Expenses — …"). Money spent or
 * committed, never a budget. The list is filtered and paged by the server.
 */
export function ExpensesView({
  initialList,
  initialSummary,
  events,
  vendors,
  timeZone,
  today,
}: {
  initialList: ListPage;
  initialSummary: ExpenseSummary;
  events: ExpenseEventOption[];
  vendors: ExpenseVendorOption[];
  timeZone: string;
  today: string;
}) {
  const router = useRouter();
  const [filters, setFilters] = useState<ExpenseFilters>(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [token, setToken] = useState(0);
  const [list, setList] = useState(initialList);
  const [summary, setSummary] = useState(initialSummary);
  const [filtered, setFiltered] = useState<ExpenseSummary | null>(null);
  const [loadedKey, setLoadedKey] = useState(`|1|0`);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [deleting, setDeleting] = useState<ExpenseView | null>(null);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Search waits for a pause in typing.
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const query = filterQuery(filters, debounced, today);
  const requestKey = `${query}|${page}|${token}`;
  const loading = requestKey !== loadedKey && loadError !== requestKey;

  useEffect(() => {
    if (requestKey === loadedKey) return;
    let cancelled = false;
    const params = new URLSearchParams(query);
    params.set("page", String(page));
    params.set("limit", String(EXPENSE_PAGE_DEFAULT));
    const get = (path: string) =>
      fetch(path, { cache: "no-store", headers: { Accept: "application/json" } });
    void (async () => {
      try {
        const [listResponse, totalResponse, filteredResponse] = await Promise.all([
          get(`/api/expenses?${params}`),
          get("/api/expenses/summary"),
          query ? get(`/api/expenses/summary?${query}`) : Promise.resolve(null),
        ]);
        if (cancelled) return;
        if ([listResponse, totalResponse, filteredResponse].some((r) => r?.status === 401)) {
          router.replace(loginHref("expired"));
          return;
        }
        if (!listResponse.ok || !totalResponse.ok || (filteredResponse && !filteredResponse.ok)) {
          throw new Error("load failed");
        }
        const listBody = (await listResponse.json()) as {
          data: ExpenseView[];
          pagination: { total: number; totalPages: number };
        };
        const totals = (await totalResponse.json()) as { data: ExpenseSummary };
        const part = filteredResponse
          ? ((await filteredResponse.json()) as { data: ExpenseSummary }).data
          : null;
        if (cancelled) return;
        // A delete can empty the last page: step back to the one before.
        if (listBody.data.length === 0 && page > 1 && listBody.pagination.total > 0) {
          setPage(Math.max(1, listBody.pagination.totalPages));
          return;
        }
        setList({ data: listBody.data, total: listBody.pagination.total });
        setSummary(totals.data);
        setFiltered(part);
        setLoadError(null);
        setLoadedKey(requestKey);
      } catch {
        if (!cancelled) setLoadError(requestKey);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [requestKey, loadedKey, query, page, router]);

  function showToast(text: string | null) {
    clearTimeout(toastTimer.current);
    setToast(text);
    if (text) toastTimer.current = setTimeout(() => setToast(null), 5000);
  }

  const reload = () => setToken((t) => t + 1);
  const changeFilters = (next: ExpenseFilters) => {
    setFilters(next);
    setPage(1);
  };
  const clearAll = () => {
    changeFilters(NO_FILTERS);
    setSearch("");
    setDebounced("");
  };

  function panelDone(outcome: ExpensePanelOutcome) {
    setPanel(null);
    if (outcome.kind === "signed-out") return router.replace(loginHref("expired"));
    if (outcome.kind === "gone") {
      showToast("That expense no longer exists.");
      return reload();
    }
    const { expense, created } = outcome;
    setHighlight(expense.id);
    showToast(
      created ? `Expense added · ${formatInrFromPaise(expense.amountPaise)}` : "Expense saved",
    );
    if (created) setPage(1);
    reload();
  }

  async function confirmDelete(expense: ExpenseView) {
    setDeleting(null);
    setFailure(null);
    const outcome = await submitAuth(`/api/expenses/${expense.id}`, {}, fetch, "DELETE");
    if (outcome.ok || outcome.kind === "not-found") {
      showToast("Expense deleted");
      return reload();
    }
    if (outcome.kind === "invalid-credentials") return router.replace(loginHref("expired"));
    setFailure(
      outcome.kind === "fields" || outcome.kind === "conflict" ? { kind: "server" } : outcome,
    );
  }

  const filtering = query !== "";
  const nothingYet = summary.count === 0 && !loading;
  const failed = loadError === requestKey;
  const firstShown = list.total ? (page - 1) * EXPENSE_PAGE_DEFAULT + 1 : 0;
  const lastShown = Math.min(page * EXPENSE_PAGE_DEFAULT, list.total);
  const pages = Math.max(1, Math.ceil(list.total / EXPENSE_PAGE_DEFAULT));

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-[32px] leading-10 font-semibold">Expenses</h1>
          <p className="text-sm text-fg-secondary">
            Everything you&apos;ve spent or committed for the wedding.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPanel({})}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
        >
          <Icon name="plus" size={20} />
          Add expense
        </button>
      </header>

      {failure ? <FailureBanner failure={failure} onDismiss={() => setFailure(null)} /> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <TotalCard summary={summary} timeZone={timeZone} />
        {summary.count ? (
          <CategoryCard
            summary={summary}
            active={filters.category}
            showAll={showAll}
            onShowAll={() => setShowAll((v) => !v)}
            onPick={(category) =>
              changeFilters({
                ...filters,
                category: filters.category === category ? "" : category,
              })
            }
          />
        ) : null}
      </div>

      {nothingYet && !filtering ? (
        <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
            <Icon name="wallet" size={28} />
          </span>
          <h2 className="font-heading text-xl font-semibold">No expenses yet</h2>
          <p className="max-w-md text-sm text-fg-secondary">
            Add what you&apos;ve spent or committed (deposits, outfits, flowers) and see your
            wedding total in one place.
          </p>
          <button
            type="button"
            onClick={() => setPanel({})}
            className="mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
          >
            <Icon name="plus" size={20} />
            Add your first expense
          </button>
        </section>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-3">
            <div className="relative">
              <Icon
                name="search"
                size={20}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-secondary"
              />
              <input
                type="search"
                aria-label="Search expenses"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search expenses…"
                className="min-h-11 w-full rounded-lg border border-control-border bg-surface pr-3 pl-10 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
              />
            </div>
            <div className="-mx-3 flex items-center gap-2 overflow-x-auto px-3 pb-1 sm:flex-wrap sm:overflow-visible [mask-image:linear-gradient(to_right,black_80%,transparent)] sm:[mask-image:none]">
              <FilterDropdown
                label="Category"
                any="All"
                value={filters.category}
                onChange={(category) =>
                  changeFilters({ ...filters, category: category as ExpenseCategory | "" })
                }
                options={CATEGORY_OPTIONS}
              />
              <FilterDropdown
                label="Event"
                any="All events"
                value={filters.eventId}
                onChange={(eventId) => changeFilters({ ...filters, eventId })}
                options={[
                  ...events.map((e) => ({ value: e.id, label: e.name })),
                  { value: "none", label: "Not tied to an event" },
                ]}
              />
              <FilterDropdown
                label="Date"
                any="All time"
                value={filters.range}
                onChange={(range) => changeFilters({ ...filters, range: range as DateRange })}
                options={DATE_RANGE_OPTIONS}
              />
              {activeFilterCount(filters) || search ? (
                <button
                  type="button"
                  onClick={clearAll}
                  className="min-h-11 shrink-0 px-2 text-sm font-medium text-primary hover:underline"
                >
                  Clear filters
                </button>
              ) : null}
            </div>
            {filters.range === "custom" ? (
              <div className="flex flex-wrap items-end gap-3">
                <DateInput
                  label="From"
                  value={filters.from}
                  max={filters.to || undefined}
                  onChange={(from) => changeFilters({ ...filters, from })}
                />
                <DateInput
                  label="To"
                  value={filters.to}
                  min={filters.from || undefined}
                  onChange={(to) => changeFilters({ ...filters, to })}
                />
              </div>
            ) : null}
          </div>

          {filtering && filtered && !failed ? (
            <p className="text-sm text-fg-secondary" aria-live="polite">
              Showing{" "}
              <strong className="font-semibold text-fg">
                {formatInrFromPaise(filtered.totalExpensePaise)}
              </strong>{" "}
              across {filtered.count} {filtered.count === 1 ? "expense" : "expenses"}
            </p>
          ) : null}

          {failed ? (
            <section
              role="alert"
              className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center"
            >
              <Icon name="cloudOff" size={32} className="text-primary" />
              <h2 className="font-heading text-xl font-semibold">
                Couldn&apos;t load your expenses
              </h2>
              <p className="text-sm text-fg-secondary">
                Please check your connection and try again.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoadError(null);
                  reload();
                }}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-4 text-sm font-medium hover:bg-subtle"
              >
                <Icon name="refresh" size={18} />
                Try again
              </button>
            </section>
          ) : list.data.length === 0 && !loading ? (
            <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
              <Icon name="filterOff" size={32} className="text-primary" />
              <h2 className="font-heading text-xl font-semibold">No expenses match your filters</h2>
              <p className="max-w-md text-sm text-fg-secondary">
                Try another search, or clear the filters to see all {summary.count} expenses.
              </p>
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-subtle"
              >
                Clear all filters
              </button>
            </section>
          ) : (
            <div
              aria-busy={loading}
              className={cn(
                "rounded-xl border border-border bg-surface transition-opacity",
                loading ? "opacity-60" : null,
              )}
            >
              <div
                aria-hidden="true"
                className={cn(
                  "hidden rounded-t-xl border-b border-border bg-subtle/60 px-4 py-2 text-xs font-medium text-fg-secondary",
                  GRID,
                )}
              >
                <span>Date</span>
                <span>Expense</span>
                <span>Category</span>
                <span>Event</span>
                <span>Added by</span>
                <span className="text-right">Amount</span>
                <span />
              </div>
              <ul aria-label="Expenses" className="divide-y divide-border">
                {list.data.map((expense, index) => {
                  const newDay =
                    index === 0 || list.data[index - 1]!.expenseDate !== expense.expenseDate;
                  return (
                    <ExpenseRow
                      key={expense.id}
                      expense={expense}
                      dayHeading={newDay ? formatExpenseDate(expense.expenseDate) : null}
                      highlighted={highlight === expense.id}
                      onEdit={(e) => setPanel({ expense: e })}
                      onDelete={setDeleting}
                    />
                  );
                })}
              </ul>
              {list.total > EXPENSE_PAGE_DEFAULT ? (
                <nav
                  aria-label="Pages"
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-sm"
                >
                  <span className="text-fg-secondary">
                    Showing {firstShown}–{lastShown} of {list.total}
                  </span>
                  <span className="flex items-center gap-1">
                    <PageButton
                      label="Previous page"
                      icon="chevronLeft"
                      disabled={page === 1}
                      onClick={() => setPage(page - 1)}
                    />
                    <span className="px-2 tabular-nums">
                      Page {page} of {pages}
                    </span>
                    <PageButton
                      label="Next page"
                      icon="chevronRight"
                      disabled={page >= pages}
                      onClick={() => setPage(page + 1)}
                    />
                  </span>
                </nav>
              ) : null}
            </div>
          )}
        </>
      )}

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

      {panel ? (
        <ExpensePanel
          key={panel.expense?.id ?? "add"}
          expense={panel.expense}
          events={events}
          vendors={vendors}
          timeZone={timeZone}
          today={today}
          onClose={() => setPanel(null)}
          onDone={panelDone}
          onDelete={(expense) => {
            setPanel(null);
            setDeleting(expense);
          }}
        />
      ) : null}

      {deleting ? (
        <ConfirmDialog
          title="Delete this expense?"
          body={`${deleting.title} · ${formatInrFromPaise(deleting.amountPaise)} on ${formatExpenseDate(deleting.expenseDate)} will be removed from your total. This can't be undone.`}
          cancelLabel="Keep expense"
          confirmLabel="Delete expense"
          onCancel={() => setDeleting(null)}
          onConfirm={() => void confirmDelete(deleting)}
        />
      ) : null}
    </div>
  );
}

function TotalCard({ summary, timeZone }: { summary: ExpenseSummary; timeZone: string }) {
  const categories = summary.byCategory.length;
  return (
    <section
      aria-label="Total wedding expense"
      className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
        <span className="flex size-9 items-center justify-center rounded-full bg-primary-tint text-primary">
          <Icon name="wallet" size={20} />
        </span>
        Total wedding expense
      </div>
      <div className="flex flex-col gap-1">
        <p className="font-heading text-4xl font-semibold tabular-nums sm:text-[44px]">
          {formatInrFromPaise(summary.totalExpensePaise)}
        </p>
        <p className="text-sm text-fg-secondary">
          {summary.count
            ? `${summary.count} ${summary.count === 1 ? "expense" : "expenses"} across ${categories} ${categories === 1 ? "category" : "categories"}${summary.lastAddedAt ? ` · last added ${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(new Date(summary.lastAddedAt))}` : ""}`
            : "Nothing added yet"}
        </p>
      </div>
    </section>
  );
}

function CategoryCard({
  summary,
  active,
  showAll,
  onShowAll,
  onPick,
}: {
  summary: ExpenseSummary;
  active: "" | ExpenseCategory;
  showAll: boolean;
  onShowAll: () => void;
  onPick: (category: ExpenseCategory) => void;
}) {
  const rows = showAll ? summary.byCategory : summary.byCategory.slice(0, TOP_CATEGORIES);
  const hidden = summary.byCategory.length - TOP_CATEGORIES;
  const largest = summary.byCategory[0]?.amountPaise ?? 1;
  return (
    <section
      aria-labelledby="by-category"
      className="rounded-xl border border-border bg-surface p-5"
    >
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 id="by-category" className="text-sm font-medium">
          By category
        </h2>
        <span className="text-xs text-fg-secondary">Click a category to filter</span>
      </div>
      <ul className="flex flex-col gap-1">
        {rows.map((row) => (
          <li key={row.category}>
            <button
              type="button"
              aria-pressed={active === row.category}
              onClick={() => onPick(row.category)}
              className={cn(
                "flex w-full flex-col gap-1 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-subtle",
                active === row.category ? "bg-primary-tint" : null,
              )}
            >
              <span className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    name={CATEGORY_ICONS[row.category]}
                    size={16}
                    className="shrink-0 text-fg-secondary"
                  />
                  <span className="truncate">{CATEGORY_LABELS[row.category]}</span>
                </span>
                <span className="shrink-0 tabular-nums">
                  {formatInrFromPaise(row.amountPaise)}{" "}
                  <span className="text-xs text-fg-secondary">
                    ({shareOf(row.amountPaise, summary.totalExpensePaise)})
                  </span>
                </span>
              </span>
              <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-subtle">
                <span
                  className="block h-full rounded-full bg-primary/40"
                  style={{ width: `${Math.max(2, (row.amountPaise / largest) * 100)}%` }}
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={onShowAll}
          aria-expanded={showAll}
          className="mt-2 min-h-9 px-2 text-sm font-medium text-primary hover:underline"
        >
          {showAll ? "Show fewer" : `+ ${hidden} more`}
        </button>
      ) : null}
    </section>
  );
}

function ExpenseRow({
  expense,
  dayHeading,
  highlighted,
  onEdit,
  onDelete,
}: {
  expense: ExpenseView;
  /** Shown above the card on phones when the day changes. */
  dayHeading: string | null;
  highlighted: boolean;
  onEdit: (expense: ExpenseView) => void;
  onDelete: (expense: ExpenseView) => void;
}) {
  const by = expense.addedBy;
  return (
    <li
      className={cn(
        "first:rounded-t-xl last:rounded-b-xl",
        highlighted ? "bg-primary-tint/50" : null,
      )}
    >
      {dayHeading ? (
        <p className="bg-subtle/60 px-4 py-1.5 text-xs font-medium text-fg-secondary lg:hidden">
          {dayHeading}
        </p>
      ) : null}
      <div className={cn("flex items-start gap-3 px-4 py-3", GRID)}>
        <span className="hidden text-sm text-fg-secondary lg:block">
          {formatExpenseDate(expense.expenseDate)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 lg:contents">
          <span className="flex min-w-0 items-start justify-between gap-3 lg:block">
            <span className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-medium">{expense.title}</span>
              {expense.vendor || expense.notes ? (
                <span className="truncate text-xs text-fg-secondary">
                  {[expense.vendor?.name, expense.notes].filter(Boolean).join(" · ")}
                </span>
              ) : null}
            </span>
            <span className="shrink-0 text-sm font-semibold tabular-nums lg:hidden">
              {formatInrFromPaise(expense.amountPaise)}
            </span>
          </span>
          <span className="flex flex-wrap items-center gap-1.5 lg:contents">
            <span>
              <span className="inline-flex min-h-6 items-center gap-1 rounded-full bg-primary-tint px-2 text-xs text-fg">
                <Icon name={CATEGORY_ICONS[expense.category]} size={14} />
                {CATEGORY_LABELS[expense.category]}
              </span>
            </span>
            <span className="text-xs text-fg-secondary lg:text-sm">
              {expense.event ? (
                <span className="inline-flex min-h-6 items-center rounded-full border border-border px-2 text-xs text-fg">
                  {expense.event.name}
                </span>
              ) : (
                <span className="hidden lg:inline">—</span>
              )}
            </span>
            <span className="flex items-center gap-1.5 text-xs text-fg-secondary lg:text-sm lg:text-fg">
              {by ? (
                <>
                  <span
                    aria-hidden="true"
                    className="hidden size-6 items-center justify-center rounded-full bg-subtle text-[10px] font-semibold text-fg-secondary lg:flex"
                  >
                    {initials(by.name)}
                  </span>
                  <span className="lg:hidden">by </span>
                  {firstName(by.name)}
                </>
              ) : (
                "Former member"
              )}
            </span>
            <span className="hidden text-right text-sm font-semibold tabular-nums lg:block">
              {formatInrFromPaise(expense.amountPaise)}
            </span>
          </span>
        </div>
        <RowMenu expense={expense} onEdit={onEdit} onDelete={onDelete} />
      </div>
    </li>
  );
}

function RowMenu({
  expense,
  onEdit,
  onDelete,
}: {
  expense: ExpenseView;
  onEdit: (expense: ExpenseView) => void;
  onDelete: (expense: ExpenseView) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, ref);
  const { up } = useMenuPlacement(open, ref, 110);
  return (
    <div ref={ref} className="relative -my-1.5 -mr-2">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Actions for ${expense.title}`}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-full hover:bg-subtle"
      >
        <Icon name="more" size={22} />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={`Actions for ${expense.title}`}
          className={cn(menuPanel, up ? "bottom-full mb-1" : "top-full mt-1", "right-0")}
        >
          <button
            type="button"
            role="menuitem"
            className={menuItem}
            onClick={() => {
              setOpen(false);
              onEdit(expense);
            }}
          >
            <Icon name="edit" size={18} />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className={cn(menuItem, "text-error-fg")}
            onClick={() => {
              setOpen(false);
              onDelete(expense);
            }}
          >
            <Icon name="delete" size={18} />
            Delete
          </button>
        </div>
      ) : null}
    </div>
  );
}

function PageButton({
  label,
  icon,
  disabled,
  onClick,
}: {
  label: string;
  icon: "chevronLeft" | "chevronRight";
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex size-11 items-center justify-center rounded-lg border border-border hover:bg-subtle disabled:opacity-40"
    >
      <Icon name={icon} size={20} />
    </button>
  );
}

function DateInput({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string;
  min?: string;
  max?: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs font-medium text-fg-secondary">
      {label}
      <input
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-lg border border-control-border bg-surface px-3 text-base text-fg focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
      />
    </label>
  );
}

/** Loading skeleton (Stitch "Expenses — Loading"). */
export function ExpensesSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading expenses"
      className="mx-auto flex w-full max-w-[1040px] animate-pulse flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
    >
      <div className="h-10 w-48 rounded-lg bg-subtle" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="h-40 rounded-xl bg-subtle" />
        <div className="h-40 rounded-xl bg-subtle" />
      </div>
      <div className="h-24 rounded-xl bg-subtle" />
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-14 rounded-lg bg-subtle" />
        ))}
      </div>
    </div>
  );
}
