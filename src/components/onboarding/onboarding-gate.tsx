import { redirect } from "next/navigation";
import { OnboardingFlow } from "./onboarding-flow";

import { AFTER_AUTH_HREF, loginHref } from "@/components/auth/auth-routes";
import { hasPendingInvitation } from "@/modules/member-invitations/service";
import { hasWedding } from "@/modules/weddings/service";
import { readServerSession } from "@/server/auth/server-session";

/**
 * Onboarding is only for signed-in users without a wedding. Reads the session,
 * so the page renders it inside <Suspense>. Mentions a pending invitation for
 * the account's email, so invited family don't create a second wedding.
 */
export async function OnboardingGate() {
  const { user, hadCookie } = await readServerSession();
  if (!user) redirect(hadCookie ? loginHref("expired") : loginHref());
  if (await hasWedding(user)) redirect(AFTER_AUTH_HREF);
  return <OnboardingFlow hasPendingInvitation={await hasPendingInvitation(user)} />;
}
