import "server-only";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import { listWeddingEvents } from "@/modules/events/repository";
import { listMembersWithUsers } from "@/modules/memberships/repository";
import type { WeddingDocument } from "@/modules/weddings/model";
import { defaultWeddingTitle } from "@/modules/weddings/schemas";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { daysBetween, todayInTimeZone, utcToZoned } from "@/lib/dates";
import { AppError } from "@/server/http/app-error";

import { sampleDashboard } from "./sample";
import type { DashboardEvent, DashboardView } from "./schemas";

/** Members shown as avatars on the dashboard. */
export const MEMBER_PREVIEW = 4;
/** Events shown in "Ceremonies & events". */
export const EVENT_PREVIEW = 4;

/**
 * Everything the dashboard shows, for the signed-in user's own wedding
 * (weddingId from the membership, never from the client).
 */
export async function getDashboard(user: PublicUser, now = new Date()): Promise<DashboardView> {
  const current = await getCurrentWedding(user);
  if (!current) throw new AppError("NOT_FOUND", NO_WEDDING_MESSAGE);
  const { wedding, role } = current;

  const today = todayInTimeZone(wedding.timeZone, now);
  const weddingId = new Types.ObjectId(wedding._id);
  const [allMembers, events] = await Promise.all([
    listMembersWithUsers(weddingId),
    listWeddingEvents(weddingId),
  ]);
  const members = allMembers.filter((m) => m.user !== null);
  const sample = sampleDashboard({
    weddingDate: wedding.weddingDate,
    today,
    brideName: wedding.brideName,
    groomName: wedding.groomName,
  });
  // Once the couple adds an event, the events card shows theirs (DECISIONS #31).
  const realEvents = events.length > 0;
  const upcomingEvents: DashboardEvent[] = events
    .filter((event) => (event.endsAt ?? event.startsAt) >= now)
    .slice(0, EVENT_PREVIEW)
    .map((event) => {
      const local = utcToZoned(event.startsAt, wedding.timeZone);
      return {
        id: event._id.toString(),
        name: event.name,
        date: local.date,
        time: local.time,
        venue: event.venueName ?? null,
        guestCount: null,
      };
    });

  return {
    role,
    wedding: {
      title: wedding.title ?? defaultWeddingTitle(wedding.brideName, wedding.groomName),
      brideName: wedding.brideName,
      groomName: wedding.groomName,
      place: placeOf(wedding.location),
      timeZone: wedding.timeZone,
    },
    countdown: {
      weddingDate: wedding.weddingDate,
      today,
      daysRemaining: daysBetween(today, wedding.weddingDate),
    },
    members: {
      count: members.length,
      preview: members.slice(0, MEMBER_PREVIEW).map((m) => ({
        membershipId: m._id.toString(),
        name: m.user!.name,
        role: m.role,
      })),
    },
    ...sample,
    summary: { ...sample.summary, events: realEvents ? events.length : sample.summary.events },
    upcomingEvents: realEvents ? upcomingEvents : sample.upcomingEvents,
    sample: {
      summary: true,
      upcomingEvents: !realEvents,
      upcomingTasks: true,
      upcomingPayments: true,
    },
  };
}

export type ShellData = {
  weddingTitle: string;
  weddingSubtitle: string;
  members: { membershipId: string; name: string }[];
};

/** "14 Feb 2027 · Dehradun": the identity line under the couple's names. */
export function shellSubtitle(weddingDate: string, city?: string): string {
  const [y, m, d] = weddingDate.split("-").map(Number);
  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return city ? `${date} · ${city}` : date;
}

/** Identity and member avatars for the signed-in shell (every wedding page). */
export async function getShellData(wedding: WeddingDocument): Promise<ShellData> {
  const members = await listMembersWithUsers(new Types.ObjectId(wedding._id));
  return {
    weddingTitle: wedding.title ?? defaultWeddingTitle(wedding.brideName, wedding.groomName),
    weddingSubtitle: shellSubtitle(wedding.weddingDate, wedding.location.city),
    members: members
      .filter((m) => m.user !== null)
      .slice(0, MEMBER_PREVIEW)
      .map((m) => ({ membershipId: m._id.toString(), name: m.user!.name })),
  };
}

function placeOf(location: { city?: string; state?: string; formattedAddress?: string }) {
  const short = [location.city, location.state].filter(Boolean).join(", ");
  return short || location.formattedAddress || null;
}
