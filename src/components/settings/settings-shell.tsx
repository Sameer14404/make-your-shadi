import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

import { AFTER_AUTH_HREF } from "@/components/auth/auth-routes";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Icon, IconFont } from "@/components/icons";

/**
 * Frame of the Stitch "Wedding Details" screens until the dashboard shell
 * exists: wordmark, "Back to dashboard" and sign out, then the page heading.
 * Mobile puts the back link on its own row under the wordmark.
 */
export function SettingsShell({
  title,
  description,
  onBack,
  children,
}: {
  title: string;
  description: string;
  /** Called before leaving via "Back to dashboard"; may preventDefault (unsaved changes). */
  onBack?: (event: MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}) {
  return (
    <div data-theme="light" className="flex min-h-dvh flex-col bg-background text-fg">
      <IconFont />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 px-4 py-1 lg:h-16 lg:flex-nowrap lg:px-8 lg:py-0">
          <span className="font-heading text-xl font-semibold">Make My Marriage</span>
          <span aria-hidden="true" className="hidden h-4 w-px bg-border lg:block" />
          <Link
            href={AFTER_AUTH_HREF}
            onClick={onBack}
            className="order-last inline-flex min-h-10 basis-full items-center gap-1 text-sm font-medium text-primary hover:underline lg:order-none lg:min-h-11 lg:basis-auto"
          >
            <Icon name="arrowLeft" size={18} />
            <span>Back to dashboard</span>
          </Link>
          <div className="ml-auto">
            <SignOutButton variant="link" />
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-4 pt-6 lg:gap-6 lg:pt-8 lg:pb-12">
        <div className="flex flex-col gap-1">
          <h1 className="text-[1.75rem] leading-9 font-semibold lg:text-[2rem] lg:leading-10">
            {title}
          </h1>
          <p className="text-pretty text-fg-secondary lg:text-lg">{description}</p>
        </div>
        {children}
      </main>
    </div>
  );
}

export const WEDDING_DETAILS_TITLE = "Wedding details";
export const WEDDING_DETAILS_DESCRIPTION =
  "Update your wedding's basic information. Everyone planning with you will see the changes.";

export const MEMBERS_TITLE = "Wedding members";
export const MEMBERS_DESCRIPTION =
  "Invite family and friends to plan with you. Admins can manage members; Managers help plan.";
