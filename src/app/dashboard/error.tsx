"use client";

import { Icon, IconFont } from "@/components/icons";

/** Shown if the dashboard fails to load (e.g. the database is unreachable). */
/** `retry` re-fetches the page (Next 16; `reset` would only re-render). */
export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main
      data-theme="light"
      className="flex min-h-dvh items-center justify-center bg-background px-4 text-fg"
    >
      <IconFont />
      <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-border bg-surface p-8 text-center">
        <Icon name="error" size={32} className="text-primary" />
        <h1 className="font-heading text-2xl font-semibold">
          We couldn&apos;t load your dashboard
        </h1>
        <p className="text-fg-secondary">Please check your connection and try again.</p>
        <button
          type="button"
          onClick={() => retry()}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 font-medium text-on-primary hover:bg-primary-hover"
        >
          <Icon name="refresh" size={18} />
          Try again
        </button>
      </div>
    </main>
  );
}
