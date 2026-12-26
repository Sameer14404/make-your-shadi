import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { ExpensesSkeleton, ExpensesView } from "@/components/expenses/expenses-view";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { todayInTimeZone } from "@/lib/dates";
import { getExpenseBoard } from "@/modules/expenses/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Expenses",
  robots: { index: false, follow: false },
};

/** Wedding expenses (PRD 9.15): what's been spent or committed, never a budget. */
export default function ExpensesPage() {
  return (
    <Suspense
      fallback={
        <div data-theme="light" className="min-h-dvh bg-background">
          <IconFont />
          <ExpensesSkeleton />
        </div>
      }
    >
      <Expenses />
    </Suspense>
  );
}

async function Expenses() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  // Date filters count back from today: render per request.
  await connection();
  const board = await getExpenseBoard(user);
  const { timeZone } = current.wedding;
  return (
    <WeddingShell user={user} current={current}>
      <ExpensesView
        initialList={board.list}
        initialSummary={board.summary}
        events={board.events}
        vendors={board.vendors}
        timeZone={timeZone}
        today={todayInTimeZone(timeZone)}
      />
    </WeddingShell>
  );
}
