import Link from "next/link";

import { GUESTS_HREF } from "@/components/auth/auth-routes";
import { Icon } from "@/components/icons";
import type { RsvpSummary } from "@/modules/guests/schemas";

import { RSVP_PILL } from "./guest-format";

/** "Guests invited" on an event page: who is invited to this event and their replies. */
export function EventGuestsCard({ summary }: { summary: RsvpSummary }) {
  const replied = summary.attendingInvitations + summary.notAttendingInvitations;
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-fg-secondary uppercase">
          <Icon name="users" size={18} className="text-primary" />
          Guests invited
        </h2>
        {summary.totalGuests > 0 ? (
          <span className="text-xs text-fg-secondary tabular-nums">
            {`${replied} of ${summary.totalGuests} replied`}
          </span>
        ) : null}
      </div>
      {summary.totalGuests === 0 ? (
        <p className="text-sm text-fg-secondary">
          No guests are invited to this event yet. Tick it on a guest&apos;s invitation in Guests
          &amp; RSVP.
        </p>
      ) : (
        <>
          <p className="flex items-baseline gap-2">
            <span className="font-heading text-3xl font-semibold tabular-nums">
              {summary.totalPeopleInvited}
            </span>
            <span className="text-sm text-fg-secondary">
              {`people · ${summary.totalGuests} ${summary.totalGuests === 1 ? "invitation" : "invitations"}`}
            </span>
          </p>
          <ul className="flex flex-wrap gap-2 text-xs font-medium">
            <li className={`rounded-full px-2.5 py-0.5 ${RSVP_PILL.ATTENDING}`}>
              {`${summary.totalPeopleAttending} attending`}
            </li>
            <li className={`rounded-full px-2.5 py-0.5 ${RSVP_PILL.PENDING}`}>
              {`${summary.pendingInvitations} pending`}
            </li>
            <li className={`rounded-full px-2.5 py-0.5 ${RSVP_PILL.NOT_ATTENDING}`}>
              {`${summary.notAttendingInvitations} declined`}
            </li>
          </ul>
        </>
      )}
      <Link
        href={GUESTS_HREF}
        className="inline-flex min-h-11 w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
      >
        Manage guests
        <Icon name="arrowRight" size={16} />
      </Link>
    </section>
  );
}
