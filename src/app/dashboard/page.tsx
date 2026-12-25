import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { IconFont } from "@/components/icons";
import Link from "next/link";

import {
  MEMBERS_HREF,
  ONBOARDING_HREF,
  WEDDING_DETAILS_HREF,
  loginHref,
} from "@/components/auth/auth-routes";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { Spinner } from "@/components/ui/spinner";
import { WeddingPreview } from "@/components/onboarding/wedding-preview";
import { todayInTimeZone } from "@/lib/dates";
import { defaultWeddingTitle } from "@/modules/weddings/schemas";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Your wedding",
  robots: { index: false, follow: false },
};

/**
 * Placeholder until step 3b builds the real dashboard. Shows the wedding from
 * the user's membership and offers sign out. No wedding yet → onboarding.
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
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);
  const { wedding } = current;

  return (
    <section className="flex w-full max-w-md flex-col gap-6 rounded-xl border border-border bg-surface p-8">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-fg-secondary">You&apos;re signed in</p>
        <h1 className="text-3xl font-semibold">Welcome, {user.name}</h1>
        <p className="text-fg-secondary">{user.email}</p>
      </div>
      <WeddingPreview
        title={wedding.title ?? defaultWeddingTitle(wedding.brideName, wedding.groomName)}
        weddingDate={wedding.weddingDate}
        place={wedding.location.formattedAddress ?? ""}
        today={todayInTimeZone(wedding.timeZone)}
      />
      <Link
        href={WEDDING_DETAILS_HREF}
        className="inline-flex min-h-tap items-center justify-center rounded-lg border border-control-border bg-surface px-4 text-sm font-medium text-fg transition-colors hover:bg-subtle"
      >
        Edit wedding details
      </Link>
      <Link
        href={MEMBERS_HREF}
        className="inline-flex min-h-tap items-center justify-center rounded-lg border border-control-border bg-surface px-4 text-sm font-medium text-fg transition-colors hover:bg-subtle"
      >
        Wedding members
      </Link>
      <p className="text-fg-secondary">
        Your full wedding dashboard comes next. For now, you can sign out and back in.
      </p>
      <SignOutButton />
    </section>
  );
}
