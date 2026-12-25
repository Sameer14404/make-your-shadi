import { Icon } from "@/components/icons";
import { countdownLabel, formatWeddingDate } from "@/lib/dates";

/** The "Akshay ❤️ Princi · 14 February 2027 · 42 days to go" card. */
export function WeddingPreview({
  title,
  weddingDate,
  place,
  today,
}: {
  title: string;
  weddingDate: string;
  place: string;
  today: string;
}) {
  return (
    <section className="flex w-full flex-col items-center gap-2 rounded-xl border border-border bg-surface p-6 text-center lg:bg-background">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="inline-flex items-center gap-1 text-sm text-fg-secondary">
        <Icon name="calendar" size={16} />
        <span>
          {formatWeddingDate(weddingDate)} · {place}
        </span>
      </p>
      <span className="inline-flex items-center gap-1 rounded-full bg-primary-tint px-4 py-1 text-xs font-medium text-fg tabular-nums">
        <Icon name="schedule" size={16} className="text-primary" />
        <span>{countdownLabel(weddingDate, today)}</span>
      </span>
    </section>
  );
}
