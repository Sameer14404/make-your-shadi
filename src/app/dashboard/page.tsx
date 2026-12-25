import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { IconFont } from "@/components/icons";
import { loginHref } from "@/components/auth/auth-routes";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Spinner } from "@/components/ui/spinner";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Your wedding",
  robots: { index: false, follow: false },
};

/**
 * Placeholder until step 3 builds wedding creation and the real dashboard.
 * It proves the session works end to end and offers sign out.
 */
export default function DashboardPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-6 py-12">
      <IconFont />
      <Suspense fallback={<Spinner label="Loading your account" />}>
        <SignedInCard />
      </Suspense>
    </main>
  );
}

async function SignedInCard() {
  const { user, hadCookie } = await readServerSession();
  // A cookie that no longer matches a session means it expired or was revoked.
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());

  return (
    <section className="flex w-full max-w-md flex-col gap-6 rounded-xl border border-border bg-surface p-8">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-fg-secondary">You&apos;re signed in</p>
        <h1 className="text-3xl font-semibold">Welcome, {user.name}</h1>
        <p className="text-fg-secondary">{user.email}</p>
      </div>
      <p className="text-fg-secondary">
        Creating your wedding and the dashboard come next. For now, you can sign out and back in.
      </p>
      <SignOutButton />
    </section>
  );
}
