import {
  SettingsShell,
  WEDDING_DETAILS_DESCRIPTION,
  WEDDING_DETAILS_TITLE,
} from "./settings-shell";

const bar = "rounded bg-subtle";
const field = "h-12 w-full rounded-lg border border-border bg-subtle";

function Section({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <div className={`h-6 rounded bg-primary-tint ${heading}`} />
      {children}
    </div>
  );
}

/** "Wedding Details — Loading Skeleton" screen, shown while the page loads. */
export function WeddingDetailsSkeleton() {
  return (
    <SettingsShell title={WEDDING_DETAILS_TITLE} description={WEDDING_DETAILS_DESCRIPTION}>
      <section
        aria-busy="true"
        aria-label="Loading wedding details"
        className="mb-6 flex flex-col gap-6 rounded-xl border border-border bg-surface p-4 motion-safe:animate-pulse lg:p-8"
      >
        <Section heading="w-32">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="flex flex-col gap-1">
                <div className={`h-4 w-24 ${bar}`} />
                <div className={field} />
              </div>
            ))}
          </div>
        </Section>
        <hr className="border-border" />
        <Section heading="w-40">
          <div className="flex flex-col gap-1">
            <div className={`h-4 w-28 ${bar}`} />
            <div className={field} />
            <div className={`h-4 w-3/4 ${bar}`} />
            <div className="h-7 w-32 rounded-full bg-primary-tint" />
          </div>
          <div className="flex flex-col gap-1">
            <div className={`h-4 w-16 ${bar}`} />
            <div className={field} />
          </div>
        </Section>
        <hr className="border-border" />
        <Section heading="w-36">
          <div className="flex flex-col gap-1">
            <div className={`h-4 w-28 ${bar}`} />
            <div className={field} />
          </div>
          <div className="flex flex-col gap-1">
            <div className={`h-4 w-24 ${bar}`} />
            <div className="h-24 w-full rounded-lg border border-border bg-subtle" />
          </div>
        </Section>
      </section>
    </SettingsShell>
  );
}
