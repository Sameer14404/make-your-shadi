import type { Metadata } from "next";
import { Suspense } from "react";

import { AFTER_AUTH_HREF } from "@/components/auth/auth-routes";
import { LoginForm } from "@/components/auth/login-form";
import { RedirectIfSignedIn } from "@/components/auth/redirect-if-signed-in";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to plan your wedding with your family on Make My Marriage.",
};

export default function LoginPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfSignedIn to={AFTER_AUTH_HREF} />
      </Suspense>
      <LoginForm />
    </>
  );
}
