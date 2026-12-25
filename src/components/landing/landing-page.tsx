import Link from "next/link";
import { Fragment } from "react";

import { cn } from "@/lib/cn";

import {
  AUDIENCES,
  CEREMONIES,
  FEATURES,
  NAV_LINKS,
  PROBLEMS,
  SIGN_UP_HREF,
  STEPS,
  type Tone,
} from "./content";
import { Faq } from "./faq";
import { Icon, IconFont, type IconName } from "@/components/icons";
import { DashboardPreview, EventPreview } from "./previews";
import { SiteHeader } from "./site-header";
import { glassCard, iconTile, primaryLink, secondaryLink, sectionShell } from "./styles";

const h2 =
  "font-heading text-[1.625rem] leading-tight font-semibold tracking-tight text-fg text-balance sm:text-[1.875rem] sm:leading-[38px]";
const h3 = "font-heading text-xl leading-[26px] font-semibold text-fg";
const body = "text-sm leading-5 text-fg-secondary";
const section = cn(sectionShell, "scroll-mt-24 py-10");

/**
 * The public landing page at `/`, built from the Stitch "Landing (Desktop)"
 * design. The design is light only, so the page always uses the light theme.
 */
export function LandingPage({ showDevLinks = false }: { showDevLinks?: boolean }) {
  return (
    <div data-theme="light" className="flex min-h-full flex-1 flex-col bg-background text-fg">
      <IconFont />
      <SiteHeader />

      <main id="top" className="flex-1 overflow-x-clip">
        {/* 2) Hero */}
        <section className={cn(sectionShell, "py-10")}>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-8">
            <div className="flex flex-col gap-6">
              <p className="inline-flex items-center gap-1 self-start rounded-full border border-border bg-surface/75 px-4 py-1 text-xs font-medium tracking-[0.2px] text-fg-secondary backdrop-blur-md">
                <Icon name="sparkles" size={16} className="text-primary" />
                All-in-one Indian wedding planner
              </p>
              <h1 className="font-heading text-[1.875rem] leading-[38px] font-semibold tracking-[-0.25px] text-balance text-fg sm:text-[2.5rem] sm:leading-[48px] sm:tracking-[-0.5px]">
                Your whole wedding, beautifully organised
              </h1>
              <p className="max-w-prose text-base leading-6 text-pretty text-fg-secondary">
                Events, guests, budget, vendors, invitations and photos — one shared space for your
                family.
              </p>
              <div className="flex flex-col gap-4 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
                <Link href={SIGN_UP_HREF} className={primaryLink}>
                  <Icon name="party" />
                  Plan your wedding — free
                </Link>
                <a href="#how-it-works" className={secondaryLink}>
                  <Icon name="play" className="text-primary" />
                  See how it works
                </a>
              </div>
            </div>
            <DashboardPreview />
          </div>
        </section>

        {/* 3) Ceremonies strip */}
        <section
          aria-label="Ceremonies"
          className="border-y border-border bg-surface/70 backdrop-blur-md"
        >
          <div
            className={cn(
              sectionShell,
              "flex flex-wrap items-center justify-center gap-x-6 gap-y-3 py-4",
            )}
          >
            {CEREMONIES.map((ceremony, index) => (
              <Fragment key={ceremony.label}>
                {index > 0 ? (
                  <span aria-hidden="true" className="hidden text-fg-muted sm:inline">
                    ·
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 text-fg">
                  <Icon
                    name={ceremony.icon}
                    size={18}
                    className={ceremony.tone === "primary" ? "text-primary" : "text-cocoa"}
                  />
                  <span className="font-heading text-xl font-semibold">{ceremony.label}</span>
                </span>
              </Fragment>
            ))}
            <span className="text-sm text-fg-secondary sm:ml-2">— all in one place</span>
          </div>
        </section>

        {/* 4) Problem vs solution */}
        <section className={section}>
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between gap-6">
              <h2 className={h2}>No more scattered WhatsApp groups and spreadsheets</h2>
              <span className="hidden shrink-0 items-center gap-1 rounded-full bg-primary-tint px-4 py-1 text-xs font-medium text-fg lg:inline-flex">
                <Icon name="check" size={16} />
                One calm source of truth
              </span>
            </div>
            <div className="grid gap-6 md:grid-cols-3">
              {PROBLEMS.map((card) => (
                <article key={card.title} className={cn(glassCard, "flex flex-col gap-4 p-6")}>
                  <IconTile icon={card.icon} tone={card.tone} className="size-11" iconSize={24} />
                  <div className="flex flex-col gap-1">
                    <h3 className={h3}>{card.title}</h3>
                    <p className={body}>{card.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 5) Feature grid */}
        <section id="features" className={cn(section, "border-t border-border")}>
          <div className="flex flex-col gap-6">
            <h2 className={h2}>Everything your celebration needs</h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((card) => (
                <article key={card.title} className={cn(glassCard, "flex flex-col gap-4 p-6")}>
                  <IconTile icon={card.icon} tone={card.tone} className="size-10" iconSize={22} />
                  <div className="flex flex-col gap-1">
                    <h3 className={h3}>{card.title}</h3>
                    <p className={body}>{card.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 6) Every event, connected */}
        <section className={cn(section, "border-t border-border")}>
          <div className="grid items-center gap-8 lg:grid-cols-12">
            <div className="flex flex-col gap-2 lg:col-span-5">
              <p className="inline-flex items-center gap-1 self-start rounded-full bg-blush px-2 py-1 text-xs font-medium text-on-blush">
                <Icon name="hub" size={16} />
                Connected ceremonies
              </p>
              <h2 className={h2}>Every event, connected</h2>
              <p className="text-base leading-6 text-pretty text-fg-secondary">
                One ceremony card links straight to its guests, vendors, tasks, expenses, and
                photos.
              </p>
            </div>
            <div className="lg:col-span-7">
              <EventPreview />
            </div>
          </div>
        </section>

        {/* 7) Built for the whole family */}
        <section className={cn(section, "border-t border-border")}>
          <div className="flex flex-col gap-6">
            <h2 className={h2}>Built for the whole family</h2>
            <div className="grid gap-6 md:grid-cols-2">
              {AUDIENCES.map((card) => (
                <article key={card.title} className={cn(glassCard, "flex items-start gap-4 p-6")}>
                  <IconTile icon={card.icon} tone={card.tone} className="size-12" iconSize={24} />
                  <div className="flex flex-col gap-1">
                    <h3 className={h3}>{card.title}</h3>
                    <p className={body}>{card.body}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 8) How it works */}
        <section id="how-it-works" className={cn(section, "border-t border-border")}>
          <div className="flex flex-col gap-6">
            <h2 className={h2}>How it works</h2>
            <ol className="grid gap-6 md:grid-cols-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className={cn(glassCard, "flex items-start gap-4 p-6")}>
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-tint text-fg">
                    <Icon name={step.icon} />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-xs font-medium text-primary">Step {index + 1}</span>
                    <h3 className={h3}>{step.title}</h3>
                    <p className={body}>{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* 9) Call-to-action band */}
        <section className={cn(sectionShell, "py-6")}>
          <div className="flex flex-col gap-6 rounded-2xl border border-border bg-primary-tint/85 px-6 py-8 backdrop-blur-md sm:px-8 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-6 sm:items-center">
              <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface/80 text-primary">
                <Icon name="party" size={26} />
              </div>
              <div className="flex flex-col gap-1">
                <h2 className={h2}>Ready to start planning?</h2>
                <p className="text-base leading-6 text-fg">
                  Create your wedding, then invite your family to plan it with you.
                </p>
              </div>
            </div>
            <Link href={SIGN_UP_HREF} className={cn(primaryLink, "shrink-0")}>
              Plan your wedding
              <Icon name="arrowRight" />
            </Link>
          </div>
        </section>

        {/* 10) FAQ */}
        <section id="faq" className={section}>
          <div className="grid gap-6 lg:grid-cols-12 lg:gap-8">
            <h2 className={cn(h2, "lg:col-span-4")}>Frequently asked questions</h2>
            <div className="lg:col-span-8">
              <Faq />
            </div>
          </div>
        </section>
      </main>

      {/* 11) Footer */}
      <footer className="border-t border-border bg-surface">
        <div
          className={cn(
            sectionShell,
            "flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between",
          )}
        >
          <p className="font-heading text-xl font-semibold text-fg">Make My Marriage</p>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="inline-flex min-h-tap items-center text-sm text-fg-secondary hover:text-fg"
              >
                {link.label}
              </a>
            ))}
            {showDevLinks ? (
              <Link
                href="/dev/ui"
                className="inline-flex min-h-tap items-center text-sm text-fg-secondary hover:text-fg"
              >
                UI kit (dev only)
              </Link>
            ) : null}
          </nav>
        </div>
      </footer>
    </div>
  );
}

function IconTile({
  icon,
  tone = "primary",
  className,
  iconSize,
}: {
  icon: IconName;
  tone?: Tone;
  className: string;
  iconSize: number;
}) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl",
        iconTile[tone],
        className,
      )}
    >
      <Icon name={icon} size={iconSize} />
    </div>
  );
}
