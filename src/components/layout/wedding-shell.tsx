import "server-only";

import type { ReactNode } from "react";

import { MEMBERS_HREF } from "@/components/auth/auth-routes";
import { IconFont } from "@/components/icons";
import type { PublicUser } from "@/modules/auth/schemas";
import { getShellData } from "@/modules/dashboard/service";
import type { CurrentWedding } from "@/modules/weddings/service";

import { AppShell } from "./app-shell";

/** The signed-in shell for a page of the user's wedding (dashboard, settings). */
export async function WeddingShell({
  user,
  current,
  children,
}: {
  user: PublicUser;
  current: CurrentWedding;
  children: ReactNode;
}) {
  const shell = await getShellData(current.wedding);
  return (
    <>
      <IconFont />
      <AppShell
        weddingTitle={shell.weddingTitle}
        weddingSubtitle={shell.weddingSubtitle}
        userName={user.name}
        members={shell.members}
        membersHref={MEMBERS_HREF}
      >
        {children}
      </AppShell>
    </>
  );
}
