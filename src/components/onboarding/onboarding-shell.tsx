import Image from "next/image";
import type { ReactNode } from "react";

import { IconFont } from "@/components/icons";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { cn } from "@/lib/cn";

import mandapPhoto from "../../../public/images/onboarding/wedding-mandap.jpg";

/**
 * Layout of the Stitch onboarding screens. Desktop: the mandap photo fills 7 of
 * 12 columns, the step card sits on the right under the wordmark. Mobile: a
 * short photo band that shrinks so the screen never scrolls (as on sign-in),
 * up to 180px on the welcome and ready screens and 140px on the steps.
 */
export function OnboardingShell({
  children,
  band = "short",
}: {
  children: ReactNode;
  band?: "tall" | "short";
}) {
  return (
    <div
      data-theme="light"
      data-auth-page=""
      className="relative flex min-h-dvh flex-col bg-background text-fg lg:grid lg:grid-cols-12"
    >
      <IconFont />
      <div
        className={cn(
          "relative min-h-16 flex-1 overflow-hidden bg-subtle lg:col-span-7 lg:max-h-none lg:min-h-dvh",
          band === "tall" ? "max-h-[180px]" : "max-h-[140px]",
        )}
      >
        <Image
          src={mandapPhoto}
          alt="Outdoor Indian wedding mandap draped in sheer ivory fabric with dusty mauve roses overlooking misty hills"
          fill
          priority
          placeholder="blur"
          sizes="(min-width: 1024px) 58vw, 100vw"
          className="object-cover object-center"
        />
        <div aria-hidden="true" className="auth-photo-fade pointer-events-none absolute inset-0" />
      </div>

      {/* Mobile: sign out floats over the photo band. */}
      <div className="absolute top-2 right-2 z-10 lg:hidden">
        <SignOutButton variant="link" />
      </div>

      <main className="flex shrink-0 flex-col gap-4 px-6 pt-1 pb-6 lg:col-span-5 lg:min-h-dvh lg:justify-between lg:px-8 lg:py-6">
        <div className="hidden items-center justify-between lg:flex">
          <span className="font-heading text-xl font-semibold">Make My Marriage</span>
          <SignOutButton variant="link" />
        </div>
        <div className="mx-auto flex w-full max-w-[420px] flex-col gap-6 lg:rounded-xl lg:border lg:border-border lg:bg-surface lg:p-8">
          {children}
        </div>
        <div className="hidden h-6 lg:block" aria-hidden="true" />
      </main>
    </div>
  );
}
