"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { z } from "zod";

import { AuthBanner } from "@/components/auth/auth-banner";
import { AuthField } from "@/components/auth/auth-field";
import { AFTER_AUTH_HREF, loginHref } from "@/components/auth/auth-routes";
import { FailureBanner, isRetryable } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon } from "@/components/icons";
import { DEFAULT_WEDDING_TIME_ZONE, todayInTimeZone } from "@/lib/dates";
import {
  type CreatedWedding,
  DESCRIPTION_MAX,
  PAST_DATE_MESSAGE,
  TITLE_MAX,
  createWeddingSchema,
  defaultWeddingTitle,
  locationSchema,
  weddingDateSchema,
} from "@/modules/weddings/schemas";

import { ArrowRight, PrimaryButton, SecondaryButton, primaryClass } from "./buttons";
import { OnboardingShell } from "./onboarding-shell";
import { StepProgress } from "./step-progress";
import { TextAreaField } from "./text-area-field";
import { WeddingPreview } from "./wedding-preview";

/**
 * Onboarding (Stitch "Onboarding — …" screens, PRD 9.2): Welcome → the couple →
 * date and place → make it yours (optional) → ready. Nothing is saved until the
 * last step, so the whole wedding is created in one request.
 */

type Step = "welcome" | 1 | 2 | 3 | "ready";
type Field = "brideName" | "groomName" | "weddingDate" | "city" | "title" | "description";
type Values = Record<Field, string>;
type Errors = Partial<Record<Field, string>>;

const STEP_OF: Record<Field, 1 | 2 | 3> = {
  brideName: 1,
  groomName: 1,
  weddingDate: 2,
  city: 2,
  title: 3,
  description: 3,
};
const FIELD_ORDER: Field[] = [
  "brideName",
  "groomName",
  "weddingDate",
  "city",
  "title",
  "description",
];

const step1Schema = createWeddingSchema.pick({ brideName: true, groomName: true });
const step2Schema = z.object({ weddingDate: weddingDateSchema, location: locationSchema });
const step3Schema = createWeddingSchema.pick({ title: true, description: true });

/** Maps API/Zod paths to form fields ("location.formattedAddress" is the city). */
function toField(path: string): Field | null {
  if (path === "location" || path.startsWith("location.")) return "city";
  return (FIELD_ORDER as string[]).includes(path) ? (path as Field) : null;
}

function collectErrors(issues: Array<{ path: PropertyKey[]; message: string }>): Errors {
  const errors: Errors = {};
  for (const issue of issues) {
    const field = toField(issue.path.map(String).join("."));
    if (field) errors[field] ??= issue.message;
  }
  return errors;
}

export function OnboardingFlow({
  hasPendingInvitation = false,
}: {
  hasPendingInvitation?: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  const [step, setStep] = useState<Step>("welcome");
  const [values, setValues] = useState<Values>({
    brideName: "",
    groomName: "",
    weddingDate: "",
    city: "",
    title: "",
    description: "",
  });
  const [titleEdited, setTitleEdited] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<BannerFailure | null>(null);
  const [alreadyHasWedding, setAlreadyHasWedding] = useState(false);
  const [pending, setPending] = useState(false);
  const [lastAction, setLastAction] = useState<"create" | "skip">("create");
  const [created, setCreated] = useState<{ wedding: CreatedWedding; title: string } | null>(null);

  const today = todayInTimeZone(DEFAULT_WEDDING_TIME_ZONE);

  // Move focus to the new heading on every step change, so screen readers
  // announce it and keyboard users start at the top.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    if (field === "title") setTitleEdited(true);
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function showErrors(next: Errors) {
    setErrors(next);
    const first = FIELD_ORDER.find((field) => next[field]);
    if (!first) return;
    const target = STEP_OF[first];
    if (target !== step) {
      setStep(target);
      return;
    }
    formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
  }

  function goTo(next: Step) {
    setErrors({});
    setBanner(null);
    setStep(next);
  }

  function continueFrom(current: 1 | 2) {
    if (current === 1) {
      // The shared schema is strict, so pass only this step's fields.
      const result = step1Schema.safeParse({
        brideName: values.brideName,
        groomName: values.groomName,
      });
      if (!result.success) return showErrors(collectErrors(result.error.issues));
      if (!titleEdited) {
        setValues((v) => ({ ...v, title: defaultWeddingTitle(v.brideName, v.groomName) }));
      }
      return goTo(2);
    }
    const result = step2Schema.safeParse({
      weddingDate: values.weddingDate,
      location: { formattedAddress: values.city },
    });
    const next = result.success ? {} : collectErrors(result.error.issues);
    if (!next.weddingDate && values.weddingDate && values.weddingDate < today) {
      next.weddingDate = PAST_DATE_MESSAGE;
    }
    if (Object.keys(next).length > 0) return showErrors(next);
    goTo(3);
  }

  async function createWedding(action: "create" | "skip") {
    if (pending) return;
    if (action === "create") {
      const result = step3Schema.safeParse({
        title: values.title,
        description: values.description,
      });
      if (!result.success) return showErrors(collectErrors(result.error.issues));
    }

    setLastAction(action);
    setPending(true);
    setBanner(null);
    const outcome = await submitAuth<CreatedWedding>("/api/wedding", {
      brideName: values.brideName,
      groomName: values.groomName,
      weddingDate: values.weddingDate,
      location: { formattedAddress: values.city },
      ...(action === "create" ? { title: values.title, description: values.description } : {}),
    });
    setPending(false);

    if (outcome.ok) {
      const title =
        (action === "create" && values.title.trim()) ||
        defaultWeddingTitle(outcome.data.brideName, outcome.data.groomName);
      setCreated({ wedding: outcome.data, title });
      return goTo("ready");
    }
    switch (outcome.kind) {
      case "fields":
        return showErrors(
          Object.fromEntries(
            Object.entries(outcome.fieldErrors).flatMap(([path, message]) => {
              const field = toField(path);
              return field ? [[field, message]] : [];
            }),
          ),
        );
      case "conflict":
        if (outcome.code === "ALREADY_HAS_WEDDING") {
          setAlreadyHasWedding(true);
          return goTo("welcome");
        }
        return setBanner({ kind: "server" });
      case "invalid-credentials":
        // 401: the session ended while onboarding.
        return router.replace(loginHref("expired"));
      default:
        return setBanner(outcome);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 1 || step === 2) continueFrom(step);
    else if (step === 3) void createWedding(isRetryable(banner) ? lastAction : "create");
  }

  const heading = (text: string, sub: string, large = false) => (
    <div className={large ? "flex flex-col items-center gap-2 text-center" : "flex flex-col gap-1"}>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className={
          large
            ? "text-[1.875rem] leading-[2.375rem] font-semibold tracking-[-0.25px] text-balance outline-none"
            : "text-2xl font-semibold outline-none lg:text-[1.875rem] lg:leading-[2.375rem]"
        }
      >
        {text}
      </h1>
      <p
        className={
          large ? "max-w-[310px] text-base text-fg-secondary" : "text-sm text-fg-secondary"
        }
      >
        {sub}
      </p>
    </div>
  );

  if (step === "welcome") {
    return (
      <OnboardingShell band="tall">
        {alreadyHasWedding ? (
          <AuthBanner tone="info" onDismiss={() => setAlreadyHasWedding(false)}>
            You already have a wedding.
          </AuthBanner>
        ) : null}
        {hasPendingInvitation && !alreadyHasWedding ? (
          // The link holds the proof of inbox access, so we can't offer it here (DECISIONS #27).
          <AuthBanner tone="info" icon="mail">
            You have a pending wedding invitation. To join that wedding, open the invitation link we
            emailed you.
          </AuthBanner>
        ) : null}
        <div className="flex flex-col items-center gap-6 text-center">
          {alreadyHasWedding ? null : <HeartBadge />}
          {heading(
            "Let's set up your wedding",
            "It takes about a minute. You can change everything later.",
            true,
          )}
        </div>
        <div className="flex flex-col items-center gap-2">
          {alreadyHasWedding ? (
            <Link href={AFTER_AUTH_HREF} className={primaryClass}>
              Go to your dashboard
              <ArrowRight />
            </Link>
          ) : (
            <PrimaryButton type="button" onClick={() => goTo(1)}>
              Get started
              <ArrowRight />
            </PrimaryButton>
          )}
          {/* Member invitations arrive in step 4; until then this is guidance only. */}
          <p className="px-2 py-3 text-center text-sm text-fg-secondary">
            Invited by family? Open the invite link from your email instead.
          </p>
        </div>
      </OnboardingShell>
    );
  }

  if (step === "ready" && created) {
    return (
      <OnboardingShell band="short">
        <div className="flex flex-col items-center gap-6 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary-tint text-primary">
            <Icon name="party" size={24} />
          </span>
          {heading("You're all set", "Your wedding space is ready to plan together.", true)}
          <WeddingPreview
            title={created.title}
            weddingDate={created.wedding.weddingDate}
            place={values.city.trim()}
            today={today}
          />
        </div>
        <div className="flex flex-col items-center gap-2">
          <Link href={AFTER_AUTH_HREF} className={primaryClass}>
            Go to your dashboard
            <ArrowRight />
          </Link>
          <p className="pt-1 text-sm text-fg-secondary">Next: add your events and invite family.</p>
        </div>
      </OnboardingShell>
    );
  }

  const retry = isRetryable(banner);

  return (
    <OnboardingShell band="short">
      <form
        ref={formRef}
        onSubmit={onSubmit}
        noValidate
        aria-busy={pending || undefined}
        className="flex flex-col gap-4 lg:gap-6"
      >
        <StepProgress step={step as 1 | 2 | 3} optional={step === 3} />
        {banner ? <FailureBanner failure={banner} onDismiss={() => setBanner(null)} /> : null}

        {step === 1 ? (
          <>
            {heading("The couple", "Who are we celebrating?")}
            <div className="flex flex-col gap-4">
              <AuthField
                label="Bride's name"
                name="brideName"
                autoComplete="off"
                placeholder="e.g. Princi"
                value={values.brideName}
                onChange={(e) => update("brideName", e.target.value)}
                error={errors.brideName}
                maxLength={60}
              />
              <AuthField
                label="Groom's name"
                name="groomName"
                autoComplete="off"
                placeholder="e.g. Akshay"
                value={values.groomName}
                onChange={(e) => update("groomName", e.target.value)}
                error={errors.groomName}
                maxLength={60}
              />
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            {heading("Date and place", "When and where is the big day?")}
            <div className="flex flex-col gap-4">
              <AuthField
                label="Wedding date"
                name="weddingDate"
                type="date"
                min={today}
                hint="Your main wedding day. You'll add Haldi, Mehndi and other events later."
                value={values.weddingDate}
                onChange={(e) => update("weddingDate", e.target.value)}
                error={errors.weddingDate}
              />
              <AuthField
                label="City"
                name="city"
                autoComplete="address-level2"
                placeholder="e.g. Dehradun, Uttarakhand"
                value={values.city}
                onChange={(e) => update("city", e.target.value)}
                error={errors.city}
                maxLength={200}
              />
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            {heading("Make it yours", "Personalise your wedding space.")}
            <div className="flex flex-col gap-3">
              <AuthField
                label="Wedding title"
                name="title"
                autoComplete="off"
                readOnly={pending}
                value={values.title}
                onChange={(e) => update("title", e.target.value)}
                error={errors.title}
                maxLength={TITLE_MAX}
              />
              <TextAreaField
                label="A short note (optional)"
                name="description"
                rows={2}
                placeholder="A warm welcome note for family..."
                readOnly={pending}
                value={values.description}
                onChange={(e) => update("description", e.target.value)}
                error={errors.description}
                maxLength={DESCRIPTION_MAX}
              />
              <div className="flex min-h-14 w-full items-center gap-2 rounded-xl border border-dashed border-control-border bg-subtle px-4 py-2 text-sm text-fg-secondary">
                <Icon name="photo" size={20} />
                <span>Cover photo: add later</span>
              </div>
            </div>
          </>
        ) : null}

        {step === 3 && (pending || retry) ? (
          <PrimaryButton type="submit" pending={pending} pendingLabel="Creating your wedding…">
            <Icon name="refresh" size={20} />
            Try again
          </PrimaryButton>
        ) : (
          <div className="grid grid-cols-2 gap-2 pt-2">
            {step === 3 ? (
              <SecondaryButton onClick={() => void createWedding("skip")}>
                Skip for now
              </SecondaryButton>
            ) : (
              <SecondaryButton onClick={() => goTo(step === 1 ? "welcome" : 1)}>
                Back
              </SecondaryButton>
            )}
            <PrimaryButton type="submit">
              {step === 3 ? "Create wedding" : "Continue"}
            </PrimaryButton>
          </div>
        )}
      </form>
    </OnboardingShell>
  );
}

function HeartBadge() {
  return (
    <span className="flex size-12 items-center justify-center rounded-full bg-primary-tint text-primary">
      <Icon name="heart" size={24} />
    </span>
  );
}
