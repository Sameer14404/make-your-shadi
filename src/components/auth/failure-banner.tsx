"use client";

import { AuthBanner } from "./auth-banner";
import type { BannerFailure } from "./use-auth-form";

/** Banner for a failed submit, worded as in the Stitch error screens. */
export function FailureBanner({
  failure,
  onDismiss,
  onRetry,
}: {
  failure: BannerFailure;
  onDismiss: () => void;
  /** Shows a "Try again" button for offline and server failures. */
  onRetry?: () => void;
}) {
  const action =
    onRetry && isRetryable(failure) ? (
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-10 items-center self-start rounded-lg border border-error-fg bg-surface px-4 text-sm font-medium text-error-fg transition-colors hover:bg-subtle"
      >
        Try again
      </button>
    ) : undefined;

  switch (failure.kind) {
    case "offline":
      return (
        <AuthBanner tone="error" icon="wifiOff" onDismiss={onDismiss} action={action}>
          You&apos;re offline. Check your connection and try again.
        </AuthBanner>
      );
    case "server":
    case "not-found":
      return (
        <AuthBanner tone="error" onDismiss={onDismiss} action={action}>
          Something went wrong on our side. Please try again in a moment.
        </AuthBanner>
      );
    case "rate-limited":
      return (
        <AuthBanner tone="error" icon="hourglass" onDismiss={onDismiss}>
          {failure.message}
        </AuthBanner>
      );
    case "conflict":
    case "invalid-credentials":
      return (
        <AuthBanner tone="error" onDismiss={onDismiss}>
          {failure.message}
        </AuthBanner>
      );
  }
}

/** Offline and server failures turn the submit button into "Try again". */
export function isRetryable(failure: BannerFailure | null): boolean {
  return failure?.kind === "offline" || failure?.kind === "server";
}
