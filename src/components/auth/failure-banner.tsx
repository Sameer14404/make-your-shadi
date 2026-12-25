"use client";

import { AuthBanner } from "./auth-banner";
import type { BannerFailure } from "./use-auth-form";

/** Banner for a failed submit, worded as in the Stitch error screens. */
export function FailureBanner({
  failure,
  onDismiss,
}: {
  failure: BannerFailure;
  onDismiss: () => void;
}) {
  switch (failure.kind) {
    case "offline":
      return (
        <AuthBanner tone="error" icon="wifiOff" onDismiss={onDismiss}>
          You&apos;re offline. Check your connection and try again.
        </AuthBanner>
      );
    case "server":
      return (
        <AuthBanner tone="error" onDismiss={onDismiss}>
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
