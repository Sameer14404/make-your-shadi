import Link from "next/link";
import type { ReactNode } from "react";

import { Icon, type IconName } from "@/components/icons";
import { cn } from "@/lib/cn";

/** Marks example content (DECISIONS #30): calm, but impossible to miss. */
export function SampleTag() {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-primary/40 px-2 py-0.5 text-[11px] leading-4 font-medium text-primary">
      Sample
    </span>
  );
}

export function DashCard({
  title,
  icon,
  sample,
  action,
  className,
  children,
}: {
  title: string;
  icon?: IconName;
  sample?: boolean;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const id = `card-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        "flex flex-col rounded-xl border border-border bg-surface p-5 lg:p-6",
        className,
      )}
    >
      <div className="flex items-center gap-2 border-b border-border pb-4">
        {icon ? <Icon name={icon} size={20} className="text-primary" /> : null}
        <h2 id={id} className="font-heading text-xl font-semibold">
          {title}
        </h2>
        {sample ? <SampleTag /> : null}
        <div className="ml-auto">{action}</div>
      </div>
      <div className="flex flex-1 flex-col pt-4">{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  icon,
  value,
  detail,
  progress,
  sample,
}: {
  label: string;
  icon: IconName;
  value: string;
  detail: string;
  /** 0–100 for a thin bar under the value. */
  progress?: number;
  sample?: boolean;
}) {
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-5"
    >
      <div className="flex items-center gap-2">
        <p className="text-sm text-fg-secondary">{label}</p>
        {sample ? <SampleTag /> : null}
        <Icon name={icon} size={20} className="ml-auto text-primary" />
      </div>
      <p className="font-heading text-[1.75rem] leading-9 font-semibold">{value}</p>
      {progress !== undefined ? (
        <div
          role="progressbar"
          aria-label={`${label} progress`}
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 overflow-hidden rounded-full bg-subtle"
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
        </div>
      ) : null}
      <p className="text-sm text-fg-secondary">{detail}</p>
    </section>
  );
}

/** A link to a section that isn't built yet: shown, not clickable. */
export function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary hover:underline"
    >
      {children}
      <Icon name="arrowRight" size={16} />
    </Link>
  );
}

export function SoonLink({ children }: { children: ReactNode }) {
  return (
    <span aria-disabled="true" className="text-sm text-fg-secondary">
      {children} · soon
    </span>
  );
}

export function ComingSoonNote({ children }: { children: ReactNode }) {
  return <p className="mt-4 text-xs text-fg-secondary">{children}</p>;
}
