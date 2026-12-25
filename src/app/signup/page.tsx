import type { Metadata } from "next";
import { Suspense } from "react";

import { AFTER_AUTH_HREF } from "@/components/auth/auth-routes";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";
import { SignupForm } from "@/components/auth/signup-form";

export const metadata: Metadata = {
  title: "Create your account",
  description: "Create a free Make My Marriage account and start planning your wedding.",
};

export default function SignupPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn to={AFTER_AUTH_HREF} />
      </Suspense>
      <SignupForm />
    </>
  );
}
