import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { Icon, IconFont } from "@/components/icons";

import authPhoto from "../../../public/images/auth/welcome-mehndi-hands.jpg";

/**
 * Layout of the Stitch "Sign In" screens. Desktop: the photo fills the left 7
 * of 12 columns and the form sits in a card on the right. Mobile: the photo is
 * a band at the top. Always light, like the design (DECISIONS #16).
 *
 * Mobile fits the screen without scrolling: the photo band takes whatever
 * height the form leaves (between 6rem and 340px). Only a screen too short for
 * the form itself scrolls, so nothing is ever cut off.
 *
 * `notice` is the info/success message (signed out, session expired). The
 * design floats it over the photo on mobile and keeps it in the card on desktop.
 */
export function AuthShell({
  title,
  children,
  notice,
}: {
  /** Page name for screen readers, e.g. "Sign in"; the wordmark is the visible heading. */
  title: string;
  children: ReactNode;
  notice?: ReactNode;
}) {
  return (
    <div
      data-theme="light"
      data-auth-page=""
      className="relative flex min-h-dvh flex-col bg-background text-fg lg:grid lg:grid-cols-12"
    >
      <IconFont />
      <div className="relative max-h-[340px] min-h-24 flex-1 overflow-hidden bg-subtle lg:col-span-7 lg:max-h-none lg:min-h-dvh">
        <Image
          src={authPhoto}
          alt="Bride's hands with mehndi holding soft blush and ivory flowers"
          fill
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 58vw, 100vw"
          className="object-cover object-center"
        />
        <div aria-hidden="true" className="auth-photo-fade pointer-events-none absolute inset-0" />
      </div>

      <main className="flex shrink-0 flex-col justify-between gap-4 px-6 pt-1 pb-4 lg:col-span-5 lg:min-h-dvh lg:gap-4 lg:px-8 lg:py-6">
        <div className="hidden justify-end lg:flex">
          <BackToHome />
        </div>

        <div className="mx-auto flex w-full max-w-[400px] flex-col items-center gap-5 text-center lg:gap-6 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-8">
          <div className="flex flex-col items-center gap-1">
            <h1 className="font-heading text-[1.875rem] leading-[2.375rem] font-semibold tracking-[-0.25px] lg:text-[2.5rem] lg:leading-[3rem] lg:tracking-[-0.5px]">
              Make My Marriage<span className="sr-only">: {title}</span>
            </h1>
            <p className="text-sm text-fg-secondary lg:text-base">
              Plan your wedding together, calmly.
            </p>
          </div>
          {notice ? (
            <div className="absolute inset-x-0 top-0 z-10 px-4 pt-4 empty:hidden lg:static lg:w-full lg:p-0">
              {notice}
            </div>
          ) : null}
          {children}
        </div>

        <div className="flex justify-center lg:hidden">
          <BackToHome />
        </div>
      </main>
    </div>
  );
}

function BackToHome() {
  return (
    <Link
      href="/"
      className="inline-flex min-h-tap items-center gap-1 rounded-lg px-2 text-sm font-medium text-fg-secondary transition-colors hover:text-fg"
    >
      <Icon name="arrowLeft" size={18} />
      Back to home
    </Link>
  );
}
