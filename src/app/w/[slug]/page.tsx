import type { Metadata } from "next";
import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";

import { IconFont } from "@/components/icons";
import { Spinner } from "@/components/ui/spinner";
import { WebsiteUnavailable, WeddingSite } from "@/components/website/wedding-site";
import { websiteSlugSchema } from "@/modules/website/schemas";
import { WEBSITE_VIEW_PER_IP, getPublicWebsite } from "@/modules/website/service";
import { AppError } from "@/server/http/app-error";
import { consumeRateLimit } from "@/server/rate-limit/rate-limiter";

export const metadata: Metadata = {
  title: "Our wedding",
  // Shared by link, not listed by search engines (DECISIONS #42).
  robots: { index: false, follow: false },
};

/** The public wedding website (PRD 9.18). No sign-in; unpublished looks like unknown. */
export default function WeddingWebsitePage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <div data-theme="light">
      <IconFont />
      <Suspense
        fallback={
          <div className="flex min-h-dvh items-center justify-center bg-[#FDF8EE]">
            <Spinner label="Opening the wedding website" />
          </div>
        }
      >
        <Website params={params} />
      </Suspense>
    </div>
  );
}

async function Website({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  await connection();
  const parsed = websiteSlugSchema.safeParse(slug);
  if (!parsed.success) return <WebsiteUnavailable />;
  const forwarded = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim();
  const views = await consumeRateLimit(WEBSITE_VIEW_PER_IP, forwarded || "unknown");
  if (!views.allowed) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-[#FDF8EE] px-4 text-center">
        <p className="max-w-sm">Too many requests. Please wait a minute and try again.</p>
      </main>
    );
  }
  const site = await getPublicWebsite(parsed.data).catch((error: unknown) => {
    if (error instanceof AppError && error.code === "NOT_FOUND") return null;
    throw error;
  });
  return site ? <WeddingSite site={site} /> : <WebsiteUnavailable />;
}
