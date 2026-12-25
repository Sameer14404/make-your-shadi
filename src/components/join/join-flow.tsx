"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";

import { AuthShell } from "@/components/auth/auth-shell";
import { AFTER_AUTH_HREF, withNext } from "@/components/auth/auth-routes";
import { FailureBanner } from "@/components/auth/failure-banner";
import { submitAuth } from "@/components/auth/submit-auth";
import type { BannerFailure } from "@/components/auth/use-auth-form";
import { Icon, type IconName } from "@/components/icons";
import { primaryClass, secondaryClass } from "@/components/onboarding/buttons";
import { Spinner } from "@/components/ui/spinner";
import { formatWeddingDate } from "@/lib/dates";
import type { PublicInvitationView } from "@/modules/member-invitations/schemas";
import { ROLE_LABELS } from "@/modules/memberships/roles";

/**
 * The page behind a member invitation link (DECISIONS #27, API_DESIGN §25–§26).
 * The server decides the first screen; joining and its errors happen here.
 */

export type JoinScreen =
  | { screen: "invalid" }
  | { screen: "expired" }
  | { screen: "used"; signedIn: boolean }
  | { screen: "has-wedding"; sameWedding: boolean }
  | { screen: "signed-out"; view: PublicInvitationView }
  | { screen: "mismatch"; view: PublicInvitationView; signedInEmail: string }
  | { screen: "join"; view: PublicInvitationView; signedInEmail: string }
  | { screen: "joined"; view: PublicInvitationView };

export function JoinFlow({ initial, joinPath }: { initial: JoinScreen; joinPath: string }) {
  const router = useRouter();
  const [state, setState] = useState<JoinScreen>(initial);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<BannerFailure | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  async function join() {
    if (pending || state.screen !== "join") return;
    const { view } = state;
    setPending(true);
    setFailure(null);
    const outcome = await submitAuth(
      `/api${joinPath.replace("/join/", "/member-invitations/")}/accept`,
      {},
    );
    setPending(false);

    if (outcome.ok) return setState({ screen: "joined", view });
    if (outcome.kind === "invalid-credentials") {
      // Session ended: sign in again and come back here.
      return router.replace(withNext("/login", joinPath));
    }
    const code = "code" in outcome ? outcome.code : undefined;
    if (outcome.kind === "conflict" && code === "INVITATION_ALREADY_ACCEPTED") {
      return setState({ screen: "used", signedIn: true });
    }
    if (outcome.kind === "conflict" && code === "ALREADY_HAS_WEDDING") {
      return setState({ screen: "has-wedding", sameWedding: false });
    }
    if (outcome.kind === "server" && code === "INVITATION_EMAIL_MISMATCH") {
      return setState({ screen: "mismatch", view, signedInEmail: state.signedInEmail });
    }
    if (outcome.kind === "fields" || outcome.kind === "not-found")
      return setState({ screen: "invalid" });
    if (outcome.kind === "server" && code === "TOKEN_EXPIRED")
      return setState({ screen: "expired" });
    if (outcome.kind === "server" && code === "INVALID_TOKEN")
      return setState({ screen: "invalid" });
    if (outcome.kind === "conflict") return setFailure({ kind: "server" });
    setFailure(outcome);
  }

  async function switchAccount() {
    if (signingOut) return;
    setSigningOut(true);
    setFailure(null);
    try {
      // Logout answers { success: true } (no `data`), or 401 if already signed out.
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      });
      if (response.ok || response.status === 401) {
        router.replace(withNext("/login", joinPath));
        router.refresh();
        return;
      }
      setFailure({ kind: "server" });
    } catch {
      setFailure({ kind: "offline" });
    }
    setSigningOut(false);
  }

  const banner = failure ? (
    <FailureBanner
      failure={failure}
      onDismiss={() => setFailure(null)}
      onRetry={() => void join()}
    />
  ) : null;

  switch (state.screen) {
    case "invalid":
      return (
        <Status
          icon="linkOff"
          heading="This invitation link isn't valid"
          text="It may have been cancelled, or the link is incomplete."
          action={
            <Link href="/" className={primaryClass}>
              Go to home
            </Link>
          }
        />
      );
    case "expired":
      return (
        <Status
          icon="hourglass"
          heading="This invitation has expired"
          text="Ask the person who invited you to send a new one."
          action={
            <Link href="/" className={secondaryClass}>
              Go to home
            </Link>
          }
        />
      );
    case "used":
      return (
        <Status
          icon="check"
          heading="This invitation has already been used"
          text="If it was you, sign in to open your wedding."
          action={
            <Link href={state.signedIn ? AFTER_AUTH_HREF : "/login"} className={primaryClass}>
              {state.signedIn ? "Go to your dashboard" : "Sign in"}
            </Link>
          }
        />
      );
    case "has-wedding":
      return (
        <Status
          icon="info"
          heading={
            state.sameWedding ? "You're already a member" : "You already belong to a wedding"
          }
          text={
            state.sameWedding
              ? "You're already part of this wedding."
              : "Each account can be part of one wedding."
          }
          action={
            <Link href={AFTER_AUTH_HREF} className={primaryClass}>
              Go to your dashboard
            </Link>
          }
        />
      );
    case "joined":
      return (
        <AuthShell title="You've joined the wedding">
          <div className="flex w-full flex-col items-center gap-4">
            <IconTile icon="party" />
            <div className="flex flex-col gap-1">
              <h2 className="text-2xl font-semibold" tabIndex={-1}>
                You&apos;ve joined the wedding
              </h2>
              <p className="text-sm text-fg-secondary">
                You can now plan together with {state.view.wedding.groomName} and{" "}
                {state.view.wedding.brideName}.
              </p>
            </div>
            <Link href={AFTER_AUTH_HREF} className={primaryClass}>
              Go to your dashboard
              <Icon name="arrowRight" size={18} />
            </Link>
          </div>
        </AuthShell>
      );
    case "signed-out":
      return (
        <AuthShell title="Join wedding">
          <Invitation view={state.view} />
          <p className="text-sm text-fg-secondary">
            This invitation is for{" "}
            <strong className="font-medium text-fg">{state.view.email}</strong>
          </p>
          <div className="flex w-full flex-col gap-2">
            <Link href={withNext("/signup", joinPath)} className={primaryClass}>
              Create an account
            </Link>
            <Link href={withNext("/login", joinPath)} className={secondaryClass}>
              I already have an account
            </Link>
          </div>
        </AuthShell>
      );
    case "mismatch":
      return (
        <AuthShell title="Join wedding">
          {banner}
          <Invitation view={state.view} />
          <p
            role="status"
            className="rounded-xl border border-border bg-pending-bg p-4 text-left text-sm text-pending-fg"
          >
            This invitation is for <strong className="font-medium">{state.view.email}</strong>, but
            you&apos;re signed in as <strong className="font-medium">{state.signedInEmail}</strong>.
          </p>
          <button
            type="button"
            onClick={() => void switchAccount()}
            aria-disabled={signingOut || undefined}
            className={primaryClass}
          >
            {signingOut ? <Spinner size="sm" label={null} /> : <Icon name="logout" size={18} />}
            {signingOut ? "Signing out…" : "Sign out and switch account"}
          </button>
        </AuthShell>
      );
    case "join":
      return (
        <AuthShell title="Join wedding">
          {banner}
          <Invitation view={state.view} />
          <p className="text-sm text-fg-secondary">
            Signed in as <strong className="font-medium text-fg">{state.signedInEmail}</strong>
          </p>
          <button
            type="button"
            onClick={() => void join()}
            aria-disabled={pending || undefined}
            className={primaryClass}
          >
            {pending ? (
              <>
                <Spinner size="sm" label={null} />
                <span>Joining…</span>
              </>
            ) : failure ? (
              <>
                <Icon name="refresh" size={18} />
                Try again
              </>
            ) : (
              "Join wedding"
            )}
          </button>
        </AuthShell>
      );
  }
}

function Invitation({ view }: { view: PublicInvitationView }) {
  const { wedding } = view;
  return (
    <section aria-label="Invitation" className="flex w-full flex-col items-center gap-3">
      <IconTile icon="heart" />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium text-fg-secondary">You&apos;re invited</p>
        <h2 className="text-2xl font-semibold text-balance">Join {wedding.title}&apos;s wedding</h2>
        <p className="inline-flex items-center justify-center gap-1 text-sm text-fg-secondary">
          <Icon name="calendar" size={16} />
          <span>
            {formatWeddingDate(wedding.weddingDate)}
            {wedding.place ? ` · ${wedding.place}` : ""}
          </span>
        </p>
      </div>
      <span className="inline-flex items-center rounded-full bg-primary-tint px-3 py-1 text-xs font-medium">
        as {ROLE_LABELS[view.role]}
      </span>
      <p className="text-xs text-fg-secondary">Invited by {view.invitedByName}</p>
    </section>
  );
}

function IconTile({ icon }: { icon: IconName }) {
  return (
    <span className="flex size-12 items-center justify-center rounded-full bg-primary-tint text-primary">
      <Icon name={icon} size={24} />
    </span>
  );
}

function Status({
  icon,
  heading,
  text,
  action,
}: {
  icon: IconName;
  heading: string;
  text: string;
  action: ReactNode;
}) {
  return (
    <AuthShell title={heading}>
      <div className="flex w-full flex-col items-center gap-4">
        <IconTile icon={icon} />
        <div className="flex flex-col gap-1">
          <h2 className="text-2xl font-semibold text-balance">{heading}</h2>
          <p className="text-sm text-pretty text-fg-secondary">{text}</p>
        </div>
        {action}
      </div>
    </AuthShell>
  );
}
