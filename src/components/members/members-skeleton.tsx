import {
  MEMBERS_DESCRIPTION,
  MEMBERS_TITLE,
  SettingsShell,
} from "@/components/settings/settings-shell";

function Row() {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-4">
        <div className="size-10 rounded-full bg-primary-tint" />
        <div className="flex flex-col gap-1">
          <div className="h-4 w-32 rounded bg-subtle" />
          <div className="h-3 w-40 rounded bg-subtle" />
        </div>
      </div>
      <div className="h-5 w-16 rounded-full bg-subtle" />
    </div>
  );
}

/** Loading state of the Wedding members page. */
export function MembersSkeleton() {
  const card = "flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 lg:p-8";
  return (
    <SettingsShell title={MEMBERS_TITLE} description={MEMBERS_DESCRIPTION}>
      <div
        aria-busy="true"
        aria-label="Loading members"
        className="mb-6 flex flex-col gap-4 motion-safe:animate-pulse lg:gap-6"
      >
        <div className={card}>
          <div className="h-6 w-36 rounded bg-primary-tint" />
          <div className="h-12 w-full rounded-lg border border-border bg-subtle" />
          <div className="h-12 w-full rounded-lg border border-border bg-subtle" />
          <div className="h-12 w-full rounded-lg bg-primary-tint" />
        </div>
        <div className={card}>
          <div className="h-6 w-32 rounded bg-primary-tint" />
          <Row />
          <Row />
        </div>
      </div>
    </SettingsShell>
  );
}
