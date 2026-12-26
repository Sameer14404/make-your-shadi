import { Suspense, type ReactNode } from "react";

import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

/**
 * The signed-in frame (sidebar, phone top bar and drawer) shared by every
 * wedding page. As a layout it stays on screen while moving between pages,
 * so only the page content shows its loading state; the frame never blinks.
 * Each page still checks the session and wedding itself and redirects.
 */
export default function WeddingAppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<FrameOutline>{children}</FrameOutline>}>
      <Frame>{children}</Frame>
    </Suspense>
  );
}

async function Frame({ children }: { children: ReactNode }) {
  const { user } = await readServerSession();
  const current = user ? await getCurrentWedding(user) : null;
  // Signed out or no wedding yet: the page redirects; draw no frame.
  if (!user || !current) return <>{children}</>;
  return (
    <WeddingShell user={user} current={current}>
      {children}
    </WeddingShell>
  );
}

/** A still outline of the frame for the first load, so the page doesn't jump when it arrives. */
function FrameOutline({ children }: { children: ReactNode }) {
  return (
    <div data-theme="light" className="flex min-h-dvh bg-background text-fg">
      <IconFont />
      <aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 border-r border-border bg-surface lg:block" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 h-14 border-b border-border bg-surface lg:hidden" />
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
