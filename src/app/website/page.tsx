import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { IconFont } from "@/components/icons";
import { WeddingShell } from "@/components/layout/wedding-shell";
import { Spinner } from "@/components/ui/spinner";
import { WebsiteSettingsView } from "@/components/website/website-settings-view";
import { getWebsiteSettings } from "@/modules/website/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Website",
  robots: { index: false, follow: false },
};

/** Wedding website and live stream settings (PRD 9.18–9.19). Admin or Manager. */
export default function WebsitePage() {
  return (
    <Suspense
      fallback={
        <div
          data-theme="light"
          className="flex min-h-dvh items-center justify-center bg-background"
        >
          <IconFont />
          <Spinner label="Loading your website" />
        </div>
      }
    >
      <Website />
    </Suspense>
  );
}

async function Website() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  const current = await getCurrentWedding(user);
  if (!current) redirect(ONBOARDING_HREF);

  await connection();
  const settings = await getWebsiteSettings(user);
  return (
    <WeddingShell user={user} current={current}>
      <WebsiteSettingsView
        initialSettings={settings}
        couple={`${current.wedding.brideName} & ${current.wedding.groomName}`}
      />
    </WeddingShell>
  );
}
