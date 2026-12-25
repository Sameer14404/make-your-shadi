import type { Metadata } from "next";
import { Suspense } from "react";

import { OnboardingFlow } from "@/components/onboarding/onboarding-flow";
import { OnboardingGate } from "@/components/onboarding/onboarding-gate";
import { Spinner } from "@/components/ui/spinner";

export const metadata: Metadata = {
  title: "Set up your wedding",
  robots: { index: false, follow: false },
};

export default function OnboardingPage() {
  return (
    <Suspense
      fallback={
        <div
          data-theme="light"
          className="flex min-h-dvh items-center justify-center bg-background"
        >
          <Spinner label="Loading" />
        </div>
      }
    >
      <OnboardingGate>
        <OnboardingFlow />
      </OnboardingGate>
    </Suspense>
  );
}
