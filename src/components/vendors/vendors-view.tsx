"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { loginHref } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon } from "@/components/icons";
import { ConfirmDialog } from "@/components/settings/confirm-dialog";
import { menuItem, menuPanel, useDismiss, useMenuPlacement } from "@/components/tasks/task-row";
import { FilterDropdown } from "@/components/ui/filter-dropdown";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/cn";
import { formatInrFromPaise } from "@/lib/format/inr";
import {
  VENDOR_CATEGORY_LABELS,
  type DiscoveryResult,
  type VendorCategory,
  type VendorEventOption,
  type VendorView,
} from "@/modules/vendors/schemas";

import {
  VENDOR_CATEGORY_OPTIONS,
  VENDOR_ICONS,
  ratingText,
  safeHref,
  telHref,
  websiteLabel,
} from "./vendor-format";
import { VendorPanel, type VendorPanelOutcome } from "./vendor-panel";

type Tab = "mine" | "discover";
type Panel = {
  vendor?: VendorView;
  place?: DiscoveryResult;
  placeCategory?: VendorCategory;
} | null;
type Totals = { count: number; agreedPaise: number; spentPaise: number };

/**
 * The Vendors page (PRD 9.16–9.17; Stitch "Vendors — …"): your vendors and
 * Google results near the wedding. No booking or payments (DECISIONS #40).
 */
export function VendorsView({
  initialVendors,
  initialTotals,
  events,
  near,
  categories,
}: {
  initialVendors: VendorView[];
  initialTotals: Totals;
  events: VendorEventOption[];
  /** The wedding's place, e.g. "Dehradun, Uttarakhand"; null when unknown. */
  near: string | null;
  categories: { value: string; label: string }[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("mine");
  const [vendors, setVendors] = useState(initialVendors);
  const [panel, setPanel] = useState<Panel>(null);
  const [archiving, setArchiving] = useState<VendorView | null>(null);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function showToast(text: string) {
    clearTimeout(toastTimer.current);
    setToast(text);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }

  function upsert(vendor: VendorView) {
    setVendors((list) =>
      list.some((v) => v.id === vendor.id)
        ? list.map((v) => (v.id === vendor.id ? vendor : v))
        : [...list, vendor].sort((a, b) => a.name.localeCompare(b.name)),
    );
  }

  function panelDone(outcome: VendorPanelOutcome) {
    setPanel(null);
    if (outcome.kind === "signed-out") return router.replace(loginHref("expired"));
    if (outcome.kind === "gone") {
      if (outcome.vendorId) setVendors((list) => list.filter((v) => v.id !== outcome.vendorId));
      return showToast("That vendor no longer exists.");
    }
    if (outcome.kind === "already-added") {
      setAdded((set) => new Set(set).add(outcome.placeId));
      return showToast("That vendor is already in your vendors.");
    }
    upsert(outcome.vendor);
    if (outcome.placeId) setAdded((set) => new Set(set).add(outcome.placeId!));
    showToast(outcome.created ? `${outcome.vendor.name} added to your vendors` : "Vendor saved");
  }

  async function archive(vendor: VendorView) {
    setArchiving(null);
    setFailure(null);
    const outcome = await submitAuth(`/api/vendors/${vendor.id}`, {}, fetch, "DELETE");
    if (outcome.ok) {
      upsert({ ...vendor, archivedAt: new Date().toISOString() });
      return showToast("Vendor archived");
    }
    if (outcome.kind === "invalid-credentials") return router.replace(loginHref("expired"));
    if (outcome.kind === "not-found") {
      setVendors((list) => list.filter((v) => v.id !== vendor.id));
      return;
    }
    setFailure(
      outcome.kind === "fields" || outcome.kind === "conflict" ? { kind: "server" } : outcome,
    );
  }

  async function restore(vendor: VendorView) {
    setFailure(null);
    const outcome = await submitAuth<VendorView>(
      `/api/vendors/${vendor.id}`,
      { archived: false },
      fetch,
      "PATCH",
    );
    if (outcome.ok) {
      upsert(outcome.data);
      return showToast("Vendor restored");
    }
    if (outcome.kind === "invalid-credentials") return router.replace(loginHref("expired"));
    setFailure(
      outcome.kind === "fields" || outcome.kind === "conflict" ? { kind: "server" } : outcome,
    );
  }

  const current = vendors.filter((v) => !v.archivedAt);
  // Count and agreed follow the list; spent comes from linked expenses.
  const totals: Totals = {
    count: current.length,
    agreedPaise: current.reduce((sum, v) => sum + (v.totalAgreedCostPaise ?? 0), 0),
    spentPaise: initialTotals.spentPaise,
  };
  const inMine = useMemo(
    () =>
      new Set([...vendors.flatMap((v) => (v.googlePlaceId ? [v.googlePlaceId] : [])), ...added]),
    [vendors, added],
  );

  return (
    <div className="mx-auto flex w-full max-w-[1040px] flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-[32px] leading-10 font-semibold">Vendors</h1>
          <p className="text-sm text-fg-secondary">
            The people and businesses making your wedding happen.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPanel({})}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
        >
          <Icon name="plus" size={20} />
          Add vendor
        </button>
      </header>

      <div role="tablist" aria-label="Vendor views" className="flex gap-1 border-b border-border">
        {(
          [
            { id: "mine", label: `My vendors (${current.length})`, icon: "store" },
            { id: "discover", label: "Discover nearby", icon: "explore" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center gap-1.5 border-b-2 px-3 text-sm whitespace-nowrap transition-colors",
              tab === item.id
                ? "border-primary font-medium text-fg"
                : "border-transparent text-fg-secondary hover:text-fg",
            )}
          >
            <Icon name={item.icon} size={18} />
            {item.label}
          </button>
        ))}
      </div>

      {failure ? <FailureBanner failure={failure} onDismiss={() => setFailure(null)} /> : null}

      {tab === "mine" ? (
        <MyVendors
          vendors={vendors}
          totals={totals}
          onAdd={() => setPanel({})}
          onDiscover={() => setTab("discover")}
          onEdit={(vendor) => setPanel({ vendor })}
          onArchive={setArchiving}
          onRestore={(vendor) => void restore(vendor)}
        />
      ) : (
        <Discover
          near={near}
          categories={categories}
          inMine={inMine}
          onAdd={(place, placeCategory) => setPanel({ place, placeCategory })}
          onAddManually={() => setPanel({})}
          onSignedOut={() => router.replace(loginHref("expired"))}
        />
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
        <VendorPanel
          key={panel.vendor?.id ?? panel.place?.googlePlaceId ?? "add"}
          vendor={panel.vendor}
          place={panel.place}
          placeCategory={panel.placeCategory}
          events={events}
          onClose={() => setPanel(null)}
          onDone={panelDone}
          onArchive={(vendor) => {
            setPanel(null);
            setArchiving(vendor);
          }}
        />
      ) : null}

      {archiving ? (
        <ConfirmDialog
          title={`Archive ${archiving.name}?`}
          body="They'll move to Archived. Expenses linked to them are kept."
          cancelLabel="Keep vendor"
          confirmLabel="Archive vendor"
          onCancel={() => setArchiving(null)}
          onConfirm={() => void archive(archiving)}
        />
      ) : null}
    </div>
  );
}

function MyVendors({
  vendors,
  totals,
  onAdd,
  onDiscover,
  onEdit,
  onArchive,
  onRestore,
}: {
  vendors: VendorView[];
  totals: Totals;
  onAdd: () => void;
  onDiscover: () => void;
  onEdit: (vendor: VendorView) => void;
  onArchive: (vendor: VendorView) => void;
  onRestore: (vendor: VendorView) => void;
}) {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const current = vendors.filter((v) => !v.archivedAt);
  const archived = vendors.filter((v) => v.archivedAt);
  const needle = search.trim().toLowerCase();
  const shown = current.filter(
    (v) =>
      (!category || v.category === category) &&
      (!needle ||
        [v.name, v.contactPerson, v.notes].some((text) => text?.toLowerCase().includes(needle))),
  );

  if (!current.length && !archived.length) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary-tint text-primary">
          <Icon name="store" size={28} />
        </span>
        <h2 className="font-heading text-xl font-semibold">No vendors yet</h2>
        <p className="max-w-md text-sm text-fg-secondary">
          Save the photographers, caterers and decorators you&apos;ve chosen, or discover some near
          you.
        </p>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={onAdd}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover"
          >
            <Icon name="plus" size={20} />
            Add vendor
          </button>
          <button
            type="button"
            onClick={onDiscover}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control-border bg-surface px-4 text-sm font-medium hover:bg-subtle"
          >
            <Icon name="explore" size={20} />
            Discover nearby
          </button>
        </div>
      </section>
    );
  }

  return (
    <>
      <section aria-label="Vendor totals" className="grid gap-3 sm:grid-cols-3">
        <Stat
          icon="handshake"
          label="Total agreed cost"
          value={formatInrFromPaise(totals.agreedPaise)}
        />
        <Stat icon="rupee" label="Spent so far" value={formatInrFromPaise(totals.spentPaise)} />
        <Stat icon="store" label="Vendors" value={String(totals.count)} />
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-0 flex-1 sm:min-w-56">
          <Icon
            name="search"
            size={20}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-secondary"
          />
          <input
            type="search"
            aria-label="Search vendors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendors…"
            className="min-h-11 w-full rounded-lg border border-control-border bg-surface pr-3 pl-10 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
          />
        </div>
        <FilterDropdown
          label="Category"
          any="All"
          value={category}
          onChange={setCategory}
          options={VENDOR_CATEGORY_OPTIONS}
        />
      </div>

      {shown.length ? (
        <ul aria-label="My vendors" className="grid gap-4 md:grid-cols-2">
          {shown.map((vendor) => (
            <VendorCard key={vendor.id} vendor={vendor} onEdit={onEdit} onArchive={onArchive} />
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-dashed border-border px-6 py-10 text-center text-sm text-fg-secondary">
          {current.length ? "No vendors match your search." : "All your vendors are archived."}
        </p>
      )}

      {archived.length ? (
        <section className="flex flex-col gap-3">
          <button
            type="button"
            aria-expanded={showArchived}
            onClick={() => setShowArchived((v) => !v)}
            className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-fg-secondary hover:text-fg"
          >
            <Icon name="expand" size={20} className={showArchived ? "rotate-180" : undefined} />
            Archived ({archived.length})
          </button>
          {showArchived ? (
            <ul
              aria-label="Archived vendors"
              className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface"
            >
              {archived.map((vendor) => (
                <li key={vendor.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-medium text-fg-secondary">
                      {vendor.name}
                    </span>
                    <span className="text-xs text-fg-secondary">
                      {VENDOR_CATEGORY_LABELS[vendor.category]}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => onRestore(vendor)}
                    className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-medium text-primary hover:bg-subtle"
                  >
                    Restore
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: "handshake" | "rupee" | "store";
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
        <Icon name={icon} size={20} />
      </span>
      <span className="flex flex-col">
        <span className="text-xs text-fg-secondary">{label}</span>
        <span className="font-heading text-xl font-semibold tabular-nums">{value}</span>
      </span>
    </div>
  );
}

function VendorCard({
  vendor,
  onEdit,
  onArchive,
}: {
  vendor: VendorView;
  onEdit: (vendor: VendorView) => void;
  onArchive: (vendor: VendorView) => void;
}) {
  const website = safeHref(vendor.website);
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary">
          <Icon name={VENDOR_ICONS[vendor.category]} size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate font-medium">{vendor.name}</span>
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex min-h-6 items-center rounded-full bg-primary-tint px-2 text-xs">
              {VENDOR_CATEGORY_LABELS[vendor.category]}
            </span>
            {vendor.source === "GOOGLE_PLACES" ? (
              <span className="text-xs text-fg-secondary">From Google</span>
            ) : null}
          </span>
        </span>
        <CardMenu vendor={vendor} onEdit={onEdit} onArchive={onArchive} />
      </div>
      <div className="flex flex-col gap-1 text-sm">
        {vendor.contactPerson ? (
          <span className="text-fg-secondary">{vendor.contactPerson}</span>
        ) : null}
        {vendor.phone ? (
          <a
            href={telHref(vendor.phone)}
            className="inline-flex w-fit items-center gap-1.5 hover:underline"
          >
            <Icon name="call" size={16} className="text-fg-secondary" />
            {vendor.phone}
          </a>
        ) : null}
        {vendor.email ? (
          <a
            href={`mailto:${vendor.email}`}
            className="inline-flex w-fit max-w-full items-center gap-1.5 hover:underline"
          >
            <Icon name="mail" size={16} className="shrink-0 text-fg-secondary" />
            <span className="truncate">{vendor.email}</span>
          </a>
        ) : null}
        {website ? (
          <a
            href={website}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit max-w-full items-center gap-1.5 hover:underline"
          >
            <Icon name="globe" size={16} className="shrink-0 text-fg-secondary" />
            <span className="truncate">{websiteLabel(website)}</span>
          </a>
        ) : null}
      </div>
      {vendor.events.length ? (
        <span className="flex flex-wrap gap-1.5">
          {vendor.events.map((event) => (
            <span
              key={event.id}
              className="inline-flex min-h-6 items-center rounded-full border border-border px-2 text-xs"
            >
              {event.name}
            </span>
          ))}
        </span>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-xs text-fg-secondary">
        <span>
          Agreed:{" "}
          <strong className="font-semibold text-fg tabular-nums">
            {vendor.totalAgreedCostPaise != null
              ? formatInrFromPaise(vendor.totalAgreedCostPaise)
              : "—"}
          </strong>
        </span>
        <span>
          Spent:{" "}
          <strong className="font-semibold text-fg tabular-nums">
            {formatInrFromPaise(vendor.spentPaise)}
          </strong>
        </span>
      </div>
    </li>
  );
}

function CardMenu({
  vendor,
  onEdit,
  onArchive,
}: {
  vendor: VendorView;
  onEdit: (vendor: VendorView) => void;
  onArchive: (vendor: VendorView) => void;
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
        aria-label={`Actions for ${vendor.name}`}
        onClick={() => setOpen((v) => !v)}
        className="flex size-11 items-center justify-center rounded-full hover:bg-subtle"
      >
        <Icon name="more" size={22} />
      </button>
      {open ? (
        <div
          role="menu"
          aria-label={`Actions for ${vendor.name}`}
          className={cn(menuPanel, up ? "bottom-full mb-1" : "top-full mt-1", "right-0")}
        >
          <button
            type="button"
            role="menuitem"
            className={menuItem}
            onClick={() => {
              setOpen(false);
              onEdit(vendor);
            }}
          >
            <Icon name="edit" size={18} />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            className={menuItem}
            onClick={() => {
              setOpen(false);
              onArchive(vendor);
            }}
          >
            <Icon name="archive" size={18} />
            Archive
          </button>
        </div>
      ) : null}
    </div>
  );
}

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      heading: string;
      results: DiscoveryResult[];
      nextPageToken: string | null;
      loadingMore: boolean;
      moreFailed: boolean;
    };

type ReadyState = Extract<SearchState, { status: "ready" }>;
/** Google's "next page" tokens don't last long, so neither do remembered searches. */
const REMEMBER_MS = 30 * 60 * 1000;
/** Read only in event handlers, never while rendering. */
const clock = () => Date.now();

type SearchBody = {
  data?: { results: DiscoveryResult[]; nextPageToken: string | null; heading: string };
  error?: { code?: string; message?: string };
};

function Discover({
  near: weddingNear,
  categories,
  inMine,
  onAdd,
  onAddManually,
  onSignedOut,
}: {
  near: string | null;
  categories: { value: string; label: string }[];
  inMine: Set<string>;
  onAdd: (place: DiscoveryResult, category?: VendorCategory) => void;
  onAddManually: () => void;
  onSignedOut: () => void;
}) {
  const [category, setCategory] = useState<string>("");
  const [text, setText] = useState("");
  const [near, setNear] = useState(weddingNear ?? "");
  const [changingNear, setChangingNear] = useState(!weddingNear);
  const [state, setState] = useState<SearchState>({ status: "idle" });
  /** The search the results belong to, for "load more". */
  const lastQuery = useRef("");
  const sentinel = useRef<HTMLDivElement>(null);
  const searchCategory = useRef<VendorCategory | undefined>(undefined);
  /**
   * Searches already run on this page, so going back to one costs no Google
   * call. Kept only in this page's memory, never stored (DECISIONS #41).
   */
  const recent = useRef(new Map<string, { at: number; state: ReadyState }>());

  async function fetchPage(params: URLSearchParams): Promise<SearchBody | "signed-out" | null> {
    try {
      const response = await fetch(`/api/vendor-discovery/search?${params}`, {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (response.status === 401) return "signed-out";
      const body = (await response.json().catch(() => ({}))) as SearchBody;
      if (response.status === 503) return { error: { code: "EXTERNAL_SERVICE_ERROR" } };
      return body;
    } catch {
      return null;
    }
  }

  async function run(nextCategory = category, nextText = text) {
    const params = new URLSearchParams();
    if (nextText.trim()) params.set("query", nextText.trim());
    else if (nextCategory) params.set("category", nextCategory);
    else return;
    if (near.trim() && near.trim() !== weddingNear) params.set("near", near.trim());
    lastQuery.current = params.toString();
    searchCategory.current = (nextCategory || undefined) as VendorCategory | undefined;
    const remembered = recent.current.get(params.toString());
    if (remembered && clock() - remembered.at < REMEMBER_MS) {
      return setState({ ...remembered.state, loadingMore: false, moreFailed: false });
    }
    setState({ status: "loading" });
    const body = await fetchPage(params);
    if (lastQuery.current !== params.toString()) return;
    if (body === "signed-out") return onSignedOut();
    if (!body)
      return setState({ status: "error", message: "Please check your connection and try again." });
    if (body.error?.code === "EXTERNAL_SERVICE_ERROR") return setState({ status: "unavailable" });
    if (!body.data) {
      return setState({
        status: "error",
        message: body.error?.message ?? "Something went wrong. Please try again.",
      });
    }
    const ready: ReadyState = {
      status: "ready",
      heading: body.data.heading,
      results: body.data.results,
      nextPageToken: body.data.nextPageToken,
      loadingMore: false,
      moreFailed: false,
    };
    recent.current.set(params.toString(), { at: clock(), state: ready });
    setState(ready);
  }

  const loadMore = useCallback(async () => {
    if (state.status !== "ready" || !state.nextPageToken || state.loadingMore) return;
    const query = lastQuery.current;
    const params = new URLSearchParams(query);
    params.set("pageToken", state.nextPageToken);
    setState({ ...state, loadingMore: true, moreFailed: false });
    const body = await fetchPage(params);
    if (lastQuery.current !== query) return;
    if (body === "signed-out") return onSignedOut();
    if (!body || !body.data) {
      setState({ ...state, loadingMore: false, moreFailed: true });
      return;
    }
    const seen = new Set(state.results.map((r) => r.googlePlaceId));
    const next: ReadyState = {
      ...state,
      results: [...state.results, ...body.data.results.filter((r) => !seen.has(r.googlePlaceId))],
      nextPageToken: body.data.nextPageToken,
      loadingMore: false,
      moreFailed: false,
    };
    const remembered = recent.current.get(query);
    recent.current.set(query, { at: remembered?.at ?? clock(), state: next });
    setState(next);
  }, [state, onSignedOut]);

  // Load the next page as the end of the list scrolls into view.
  useEffect(() => {
    const target = sentinel.current;
    if (!target || state.status !== "ready" || !state.nextPageToken || state.moreFailed) return;
    if (typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore();
      },
      { rootMargin: "400px" },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [state, loadMore]);

  const pick = (value: string) => {
    const next = category === value ? "" : value;
    setCategory(next);
    setText("");
    if (next && near.trim()) void run(next, "");
  };
  const canSearch = Boolean((text.trim() || category) && near.trim());

  return (
    <div className="flex flex-col gap-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSearch) void run();
        }}
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <Icon name="pin" size={18} className="text-primary" />
          {changingNear ? (
            <label className="flex min-w-0 flex-1 items-center gap-2">
              <span className="sr-only">City or area</span>
              <input
                value={near}
                onChange={(e) => setNear(e.target.value)}
                placeholder="Type a city or area, e.g. Dehradun"
                maxLength={120}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-control-border bg-surface px-3 text-base focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
              />
              {weddingNear ? (
                <button
                  type="button"
                  onClick={() => {
                    setNear(weddingNear);
                    setChangingNear(false);
                  }}
                  className="min-h-11 px-2 text-sm font-medium text-primary hover:underline"
                >
                  Use {weddingNear}
                </button>
              ) : null}
            </label>
          ) : (
            <>
              <span>
                Near <strong className="font-medium">{near}</strong>
              </span>
              <button
                type="button"
                onClick={() => setChangingNear(true)}
                className="min-h-9 px-1 text-sm font-medium text-primary hover:underline"
              >
                Change
              </button>
            </>
          )}
        </div>
        <div
          role="group"
          aria-label="What to look for"
          className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [mask-image:linear-gradient(to_right,black_80%,transparent)] sm:[mask-image:none]"
        >
          {categories.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={category === option.value && !text.trim()}
              onClick={() => pick(option.value)}
              className={cn(
                "inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                category === option.value && !text.trim()
                  ? "border-primary bg-primary-tint font-medium text-fg"
                  : "border-control-border text-fg-secondary hover:text-fg",
              )}
            >
              <Icon name={VENDOR_ICONS[option.value as VendorCategory]} size={16} />
              {option.label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Icon
              name="search"
              size={20}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-fg-secondary"
            />
            <input
              type="search"
              aria-label="Search for vendors"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Or search, e.g. 'candid photographer'"
              maxLength={100}
              className="min-h-11 w-full rounded-lg border border-control-border bg-surface pr-3 pl-10 text-base placeholder:text-fg-secondary focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none sm:text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={!canSearch || state.status === "loading"}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover disabled:opacity-50"
          >
            Search
          </button>
        </div>
      </form>

      {state.status === "idle" ? (
        <section className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-10 text-center">
          <Icon name="explore" size={32} className="text-primary" />
          <h2 className="font-heading text-xl font-semibold">What are you looking for?</h2>
          <p className="max-w-md text-sm text-fg-secondary">
            Pick a category or type a search to see vendors near {near.trim() || "your wedding"}.
          </p>
        </section>
      ) : state.status === "loading" ? (
        <div
          aria-busy="true"
          aria-label="Searching"
          className="grid animate-pulse gap-4 md:grid-cols-2"
        >
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-44 rounded-xl bg-subtle" />
          ))}
        </div>
      ) : state.status === "unavailable" ? (
        <section
          role="alert"
          className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center"
        >
          <Icon name="cloudOff" size={32} className="text-primary" />
          <h2 className="font-heading text-xl font-semibold">
            Vendor search isn&apos;t available right now
          </h2>
          <p className="max-w-md text-sm text-fg-secondary">
            Please try again in a little while. You can still add vendors yourself.
          </p>
          <button
            type="button"
            onClick={onAddManually}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control-border px-4 text-sm font-medium hover:bg-subtle"
          >
            <Icon name="plus" size={18} />
            Add vendor
          </button>
        </section>
      ) : state.status === "error" ? (
        <section
          role="alert"
          className="flex flex-col items-center gap-3 rounded-xl border border-border bg-surface px-6 py-12 text-center"
        >
          <Icon name="error" size={32} className="text-primary" />
          <h2 className="font-heading text-xl font-semibold">Couldn&apos;t search</h2>
          <p className="max-w-md text-sm text-fg-secondary">{state.message}</p>
          <button
            type="button"
            onClick={() => void run()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-control-border px-4 text-sm font-medium hover:bg-subtle"
          >
            <Icon name="refresh" size={18} />
            Try again
          </button>
        </section>
      ) : state.results.length === 0 ? (
        <section className="flex flex-col items-center gap-2 rounded-xl border border-border bg-surface px-6 py-12 text-center">
          <Icon name="personSearch" size={32} className="text-primary" />
          <h2 className="font-heading text-xl font-semibold">Nothing found</h2>
          <p className="max-w-md text-sm text-fg-secondary">
            No results for {state.heading.charAt(0).toLowerCase() + state.heading.slice(1)}. Try
            another category, a wider area or a different search.
          </p>
        </section>
      ) : (
        <section aria-labelledby="discover-heading" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 id="discover-heading" className="font-heading text-xl font-semibold">
                {state.heading}
              </h2>
              <p className="text-xs text-fg-secondary">
                Results from Google. Check details with the vendor before booking.
              </p>
            </div>
            <PoweredByGoogle />
          </div>
          <ul aria-label="Search results" className="grid gap-4 md:grid-cols-2">
            {state.results.map((result) => (
              <ResultCard
                key={result.googlePlaceId}
                result={result}
                added={result.inMyVendors || inMine.has(result.googlePlaceId)}
                onAdd={() => onAdd(result, searchCategory.current)}
              />
            ))}
          </ul>
          <div ref={sentinel} className="flex flex-col items-center gap-2 py-2">
            {state.loadingMore ? <Spinner label="Loading more results" /> : null}
            {state.nextPageToken && !state.loadingMore ? (
              <button
                type="button"
                onClick={() => void loadMore()}
                className="min-h-11 rounded-lg border border-control-border px-4 text-sm font-medium hover:bg-subtle"
              >
                {state.moreFailed ? "Couldn't load more. Try again" : "Show more results"}
              </button>
            ) : null}
            {!state.nextPageToken ? (
              <p className="text-xs text-fg-secondary">That&apos;s everything Google found.</p>
            ) : null}
          </div>
        </section>
      )}
    </div>
  );
}

function ResultCard({
  result,
  added,
  onAdd,
}: {
  result: DiscoveryResult;
  added: boolean;
  onAdd: () => void;
}) {
  const website = safeHref(result.website);
  const maps = safeHref(result.mapsUrl);
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex flex-col gap-1">
        <span className="font-medium">{result.name}</span>
        {result.rating != null ? (
          <span className="flex items-center gap-1 text-sm text-fg-secondary">
            <Icon name="star" size={16} className="text-primary" />
            {ratingText(result.rating, result.ratingCount)}
          </span>
        ) : null}
        {result.address || result.distanceKm != null ? (
          <span className="text-sm text-fg-secondary">
            {[result.address, result.distanceKm != null ? `${result.distanceKm} km away` : null]
              .filter(Boolean)
              .join(" · ")}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {result.phone ? (
          <a
            href={telHref(result.phone)}
            className="inline-flex items-center gap-1.5 hover:underline"
          >
            <Icon name="call" size={16} className="text-fg-secondary" />
            {result.phone}
          </a>
        ) : null}
        {website ? (
          <a
            href={website}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex max-w-full items-center gap-1.5 hover:underline"
          >
            <Icon name="globe" size={16} className="shrink-0 text-fg-secondary" />
            <span className="truncate">{websiteLabel(website)}</span>
          </a>
        ) : null}
        {maps ? (
          <a
            href={maps}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-primary hover:underline"
          >
            <Icon name="external" size={16} />
            Open in Google Maps
          </a>
        ) : null}
      </div>
      <div className="mt-auto">
        {added ? (
          <span className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-fg-secondary">
            <Icon name="tick" size={18} className="text-primary" />
            In your vendors
          </span>
        ) : (
          <button
            type="button"
            onClick={onAdd}
            aria-label={`Add ${result.name} to my vendors`}
            className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover sm:w-auto"
          >
            <Icon name="plus" size={18} />
            Add to my vendors
          </button>
        )}
      </div>
    </li>
  );
}

/** Google requires this attribution next to Places results. */
function PoweredByGoogle() {
  return <span className="text-xs text-fg-secondary">Powered by Google</span>;
}

/** Loading skeleton (Stitch "Vendors — Loading"). */
export function VendorsSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Loading vendors"
      className="mx-auto flex w-full max-w-[1040px] animate-pulse flex-col gap-5 px-4 py-6 sm:px-6 lg:px-10 lg:py-10"
    >
      <div className="h-10 w-48 rounded-lg bg-subtle" />
      <div className="h-11 w-72 rounded-lg bg-subtle" />
      <div className="grid gap-3 sm:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-20 rounded-xl bg-subtle" />
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-48 rounded-xl bg-subtle" />
        ))}
      </div>
    </div>
  );
}
