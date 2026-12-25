import { formatInrFromPaise } from "@/lib/format/inr";
import { cn } from "@/lib/cn";

import { Icon, type IconName } from "@/components/icons";
import { glassCard } from "./styles";

/*
 * Illustrations of the product, drawn with real markup. Each is one image to
 * assistive technology (role="img" plus a label), so screen readers don't read
 * the sample names and numbers inside them.
 */

const SIDEBAR: { icon: IconName; label: string }[] = [
  { icon: "home", label: "Home" },
  { icon: "calendar", label: "Events" },
  { icon: "users", label: "Guests" },
  { icon: "wallet", label: "Budget" },
  { icon: "store", label: "Vendors" },
];

const EXPENSES = [
  { vendor: "Meera Floral Studio", paise: 24_000_000 },
  { vendor: "Saffron & Sage Catering", paise: 16_500_000 },
];

export function DashboardPreview() {
  return (
    <div
      role="img"
      aria-label="Preview of a wedding dashboard, with the budget, RSVPs, vendor costs and a guest's Sangeet invitation on a phone"
      className="relative pr-4 pb-10 sm:pb-6"
    >
      <div className="rounded-2xl border border-border bg-surface/75 p-3 backdrop-blur-md sm:p-4">
        <div className="flex overflow-hidden rounded-xl border border-border bg-background/90">
          <div className="hidden w-36 shrink-0 flex-col gap-2 border-r border-border bg-surface/90 p-2 sm:flex">
            <p className="px-1 font-heading text-xs font-semibold text-fg">Ashu &amp; Priya</p>
            {SIDEBAR.map((item, index) => (
              <div
                key={item.label}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-1.5 py-1 text-xs font-medium",
                  index === 0 ? "bg-primary-tint text-fg" : "text-fg-secondary",
                )}
              >
                <Icon name={item.icon} size={14} />
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-1 flex-col gap-3 p-3 sm:gap-4 sm:p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-heading text-base font-semibold text-fg sm:text-lg">
                Wedding overview
              </p>
              <span className="rounded-full bg-primary-tint px-2 py-1 text-xs font-medium text-fg">
                48 days
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Stat icon="wallet" label="Budget" value={formatInrFromPaise(125_000_000)} />
              <Stat icon="users" label="RSVPs" value="248 / 320" />
            </div>
            <div className="flex flex-col rounded-lg border border-border bg-surface px-2">
              {EXPENSES.map((row, index) => (
                <div
                  key={row.vendor}
                  className={cn(
                    "flex items-center justify-between gap-2 py-1.5 text-xs font-medium text-fg",
                    index > 0 && "border-t border-border",
                  )}
                >
                  <span className="truncate">{row.vendor}</span>
                  <span className="tabular-nums">{formatInrFromPaise(row.paise)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="absolute right-0 -bottom-2 w-40 rounded-2xl border border-control-border/40 bg-surface/90 p-2 backdrop-blur-md sm:w-48">
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-background/90 p-2">
          <div className="flex items-center justify-between">
            <span className="font-heading text-xs font-semibold text-fg">Sangeet</span>
            <Icon name="qr" size={16} className="text-primary" />
          </div>
          <div className="flex flex-col gap-0.5 rounded-lg border border-border bg-surface p-1.5">
            <span className="text-xs font-medium text-cocoa">14 Nov · 7:30 PM</span>
            <span className="text-xs font-medium text-fg">Lakeside Terrace</span>
          </div>
          <div className="rounded-lg bg-primary px-2 py-1 text-center text-xs font-medium text-on-primary">
            Confirm RSVP
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-lg border border-border bg-surface p-2">
      <div className="flex items-center justify-between text-fg-secondary">
        <span className="text-xs font-medium">{label}</span>
        <Icon name={icon} size={16} className="text-primary" />
      </div>
      <span className="font-heading text-base font-semibold text-fg tabular-nums sm:text-lg">
        {value}
      </span>
    </div>
  );
}

const EVENT_LINKS: { icon: IconName; value: string; label: string }[] = [
  { icon: "users", value: "184", label: "Guests" },
  { icon: "store", value: "4", label: "Vendors" },
  { icon: "check", value: "6 / 8", label: "Tasks" },
  { icon: "rupee", value: "₹3.2L", label: "Expenses" },
  { icon: "image", value: "QR", label: "Photos" },
];

export function EventPreview() {
  return (
    <div
      role="img"
      aria-label="Preview of a Sangeet event card linking to its 184 guests, 4 vendors, 6 of 8 tasks done, expenses and photos"
      className={cn(glassCard, "flex flex-col gap-5 bg-surface/80 p-5 sm:p-6")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-blush text-on-blush">
            <Icon name="music" size={24} />
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium text-cocoa">
              14 Nov 2026 · 7:30 PM · Lakeside Terrace
            </span>
            <span className="font-heading text-xl font-semibold text-fg sm:text-2xl">
              Sangeet Evening
            </span>
          </div>
        </div>
        <span className="rounded-full bg-primary-tint px-3 py-1 text-xs font-medium text-fg">
          On track
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {EVENT_LINKS.map((item, index) => (
          <div
            key={item.label}
            className="flex flex-col items-center gap-1 rounded-lg border border-border bg-background/90 p-2 text-center"
          >
            <Icon
              name={item.icon}
              size={22}
              className={index % 2 === 0 ? "text-primary" : "text-cocoa"}
            />
            <span className="font-heading text-base font-semibold text-fg tabular-nums sm:text-lg">
              {item.value}
            </span>
            <span className="text-xs font-medium text-fg-secondary">{item.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
