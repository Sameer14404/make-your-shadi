import Link from "next/link";
import type { MouseEvent, ReactNode } from "react";

import { AFTER_AUTH_HREF } from "@/components/auth/auth-routes";
import { Icon, IconFont } from "@/components/icons";

/**
 * Content frame of a settings page inside the signed-in shell: page heading
 * and a narrow column. On phones a "Back to dashboard" link sits above the
 * heading (the sidebar covers it on desktop).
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
    <div data-theme="light" className="flex flex-col bg-background text-fg">
      <IconFont />
      <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col gap-4 px-4 pt-4 lg:gap-6 lg:pt-10 lg:pb-12">
        <Link
          href={AFTER_AUTH_HREF}
          onClick={onBack}
          className="inline-flex min-h-10 w-fit items-center gap-1 text-sm font-medium text-primary hover:underline lg:hidden"
        >
          <Icon name="arrowLeft" size={18} />
          <span>Back to dashboard</span>
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-[1.75rem] leading-9 font-semibold lg:text-[2rem] lg:leading-10">
            {title}
          </h1>
          <p className="text-pretty text-fg-secondary lg:text-lg">{description}</p>
        </div>
        {children}
      </div>
    </div>
  );
}

export const WEDDING_DETAILS_TITLE = "Wedding details";
export const WEDDING_DETAILS_DESCRIPTION =
  "Update your wedding's basic information. Everyone planning with you will see the changes.";

export const MEMBERS_TITLE = "Wedding members";
export const MEMBERS_DESCRIPTION =
  "Invite family and friends to plan with you. Admins can manage members; Managers help plan.";
