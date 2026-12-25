import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { AFTER_AUTH_HREF, loginHref } from "@/components/auth/auth-routes";
import { hasWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

/**
 * Onboarding is only for signed-in users without a wedding. Reads the session,
 * so the page renders it inside <Suspense>.
 */
export async function OnboardingGate({ children }: { children: ReactNode }) {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  if (await hasWedding(user)) redirect(AFTER_AUTH_HREF);
  return children;
}
