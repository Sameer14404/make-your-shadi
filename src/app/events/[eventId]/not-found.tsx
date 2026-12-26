import Link from "next/link";

import { EVENTS_HREF } from "@/components/auth/auth-routes";
import { Icon, IconFont } from "@/components/icons";

/** An unknown event, or one of another wedding (CLAUDE.md: 404, never 403). */
export default function EventNotFound() {
  return (
    <main
      data-theme="light"
      className="flex min-h-dvh items-center justify-center bg-background px-4 text-fg"
    >
      <IconFont />
      <div className="flex w-full max-w-md flex-col items-center gap-4 rounded-xl border border-border bg-surface p-8 text-center">
        <Icon name="calendar" size={32} className="text-primary" />
        <h1 className="font-heading text-2xl font-semibold">We couldn&apos;t find that event</h1>
        <p className="text-fg-secondary">It may have been removed, or the link is wrong.</p>
        <Link
          href={EVENTS_HREF}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-5 font-medium text-on-primary hover:bg-primary-hover"
        >
          <Icon name="arrowLeft" size={18} />
          Back to events
        </Link>
      </div>
    </main>
  );
}
