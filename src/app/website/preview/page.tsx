import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { ONBOARDING_HREF, loginHref } from "@/components/auth/auth-routes";
import { IconFont } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { WeddingSite } from "@/components/website/wedding-site";
import { getWebsitePreview } from "@/modules/website/service";
import { getCurrentWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

export const metadata: Metadata = {
  title: "Website preview",
  robots: { index: false, follow: false },
};

/** The couple's own website as guests will see it, published or not. Members only. */
export default function WebsitePreviewPage() {
  return (
    <div data-theme="light">
      <IconFont />
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#FDF8EE]">
            <Spinner label="Opening the preview" />
          </div>
        }
      >
        <Preview />
      </Suspense>
    </div>
  );
}

async function Preview() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  if (!(await getCurrentWedding(user))) redirect(ONBOARDING_HREF);
  await connection();
  return <WeddingSite site={await getWebsitePreview(user)} preview />;
}
