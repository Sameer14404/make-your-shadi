"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useRef, useState } from "react";

import { type AuthResponse, loginSchema } from "@/modules/auth/schemas";

import { AuthField } from "./auth-field";
import { goToNext, homeHref, withNext } from "./auth-routes";
import { useNextParam } from "./use-next-param";
import { AuthShell } from "./auth-shell";
import { FailureBanner, isRetryable } from "./failure-banner";
import { LoginNotice } from "./login-notice";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";
import { useAuthForm } from "./use-auth-form";

/** Sign in (Stitch "Make My Marriage — Sign In" and its state screens). */
export function LoginForm() {
  const router = useRouter();
  const next = useNextParam();
  const passwordRef = useRef<HTMLInputElement>(null);
  // A failed attempt replaces the "signed out" / "session expired" notice.
  const [noticeHidden, setNoticeHidden] = useState(false);

  const { formRef, fieldErrors, banner, pending, handleSubmit, clearFieldError, dismissBanner } =
    useAuthForm<unknown, AuthResponse>({
      schema: loginSchema,
      path: "/api/auth/login",
      fields: ["email", "password"],
      // Back to the invitation if one sent them here, otherwise home.
      onSuccess: (data) => (next ? goToNext(next) : router.replace(homeHref(data.hasWedding))),
      onFailure: (failure) => {
        setNoticeHidden(true);
        if (failure.kind === "invalid-credentials" && passwordRef.current) {
          // Keep the email, clear the password and let the user retype it.
          passwordRef.current.value = "";
          passwordRef.current.focus();
        }
      },
    });

  return (
    <AuthShell
      title="Sign in"
      notice={
        noticeHidden ? null : (
          // `?reason=` is request data, so it streams in; the form is in the static shell.
          <Suspense fallback={null}>
            <LoginNotice />
          </Suspense>
        )
      }
    >
      {banner ? <FailureBanner failure={banner} onDismiss={dismissBanner} /> : null}

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        aria-busy={pending || undefined}
        className="flex w-full flex-col gap-4"
      >
        <AuthField
          label="Email ID"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder="name@example.com"
          required
          readOnly={pending}
          error={fieldErrors.email}
          onChange={() => clearFieldError("email")}
        />
        <PasswordField
          ref={passwordRef}
          label="Password"
          name="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          required
          readOnly={pending}
          error={fieldErrors.password}
          onChange={() => clearFieldError("password")}
        />
        <SubmitButton pending={pending} pendingLabel="Signing in…" retry={isRetryable(banner)}>
          Sign in
        </SubmitButton>
      </form>

      <p className="text-sm text-fg-secondary">
        New here?{" "}
        <Link
          href={withNext("/signup", next)}
          className="inline-flex min-h-tap items-center font-medium text-primary hover:underline"
        >
          Create an account
        </Link>
      </p>
    </AuthShell>
  );
}
