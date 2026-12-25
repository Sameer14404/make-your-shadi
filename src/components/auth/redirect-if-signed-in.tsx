import { redirect } from "next/navigation";

import { readServerSession } from "@/server/auth/server-session";

/**
 * Sends a signed-in visitor of /login or /signup on to the app. It reads the
 * cookie, so pages render it inside <Suspense>; the form itself stays static.
 */
export async function RedirectIfSignedIn({ to }: { to: string }) {
  const { user } = await readServerSession();
  if (user) redirect(to);
  return null;
}
