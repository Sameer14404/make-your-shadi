"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { type AuthResponse, PASSWORD_MIN, signupSchema } from "@/modules/auth/schemas";

import { AuthField } from "./auth-field";
import { AuthShell } from "./auth-shell";
import { FailureBanner, isRetryable } from "./failure-banner";
import { ONBOARDING_HREF, goToNext, withNext } from "./auth-routes";
import { useNextParam } from "./use-next-param";
import { PasswordField } from "./password-field";
import { SubmitButton } from "./submit-button";
import { useAuthForm } from "./use-auth-form";

/** Create an account. Not in Stitch; built in the sign-in screen's style. */
export function SignupForm() {
  const router = useRouter();
  const next = useNextParam();
  const { formRef, fieldErrors, banner, pending, handleSubmit, clearFieldError, dismissBanner } =
    useAuthForm<unknown, AuthResponse>({
      schema: signupSchema,
      path: "/api/auth/signup",
      fields: ["name", "email", "password"],
      // A new account has no wedding yet: back to the invitation, or onboarding.
      onSuccess: () => (next ? goToNext(next) : router.replace(ONBOARDING_HREF)),
    });

  // Opened from an invitation: fill in the invited email (left editable).
  useEffect(() => {
    if (!next) return;
    const token = next.slice("/join/".length);
    const controller = new AbortController();
    fetch(`/api/public/member-invitations/${token}`, { signal: controller.signal })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: { data?: { email?: string } } | null) => {
        const input = formRef.current?.querySelector<HTMLInputElement>('input[name="email"]');
        if (input && !input.value && body?.data?.email) input.value = body.data.email;
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [next, formRef]);

  return (
    <AuthShell title="Create your account">
      {banner ? <FailureBanner failure={banner} onDismiss={dismissBanner} /> : null}

      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        aria-busy={pending || undefined}
        className="flex w-full flex-col gap-4"
      >
        <AuthField
          label="Your name"
          name="name"
          autoComplete="name"
          placeholder="e.g. Priya Sharma"
          required
          readOnly={pending}
          error={fieldErrors.name}
          onChange={() => clearFieldError("name")}
        />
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
          label="Password"
          name="password"
          autoComplete="new-password"
          placeholder="Create a password"
          hint={`At least ${PASSWORD_MIN} characters`}
          required
          readOnly={pending}
          error={fieldErrors.password}
          onChange={() => clearFieldError("password")}
        />
        <SubmitButton
          pending={pending}
          pendingLabel="Creating your account…"
          retry={isRetryable(banner)}
        >
          Create account
        </SubmitButton>
      </form>

      <p className="text-sm text-fg-secondary">
        Already have an account?{" "}
        <Link
          href={withNext("/login", next)}
          className="inline-flex min-h-tap items-center font-medium text-primary hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
