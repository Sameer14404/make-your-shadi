import "server-only";

import { Types } from "mongoose";

import type { PublicUser } from "@/modules/auth/schemas";
import type { EventDocument } from "@/modules/events/model";
import { peopleInvitedPerEvent, rsvpCounts } from "@/modules/guests/repository";
import { listWeddingEvents } from "@/modules/events/repository";
import { summaryFor } from "@/modules/expenses/service";
import { vendorTotals } from "@/modules/vendors/repository";
import { listMembersWithUsers } from "@/modules/memberships/repository";
import type { TaskDocument } from "@/modules/tasks/model";
import { listWeddingTasks } from "@/modules/tasks/repository";
import type { WeddingDocument } from "@/modules/weddings/model";
import { defaultWeddingTitle } from "@/modules/weddings/schemas";
import { NO_WEDDING_MESSAGE, getCurrentWedding } from "@/modules/weddings/service";
import { daysBetween, todayInTimeZone, utcToZoned } from "@/lib/dates";
import { AppError } from "@/server/http/app-error";

import { sampleDashboard } from "./sample";
import type { DashboardEvent, DashboardTask, DashboardView } from "./schemas";

/** Members shown as avatars on the dashboard. */
export const MEMBER_PREVIEW = 4;
/** Events shown in "Ceremonies & events". */
export const EVENT_PREVIEW = 4;
/** Open tasks shown in "Upcoming tasks". */
export const TASK_PREVIEW = 5;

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
  const [allMembers, events, tasks, guests, invitedPerEvent, expenses, vendorCount] =
    await Promise.all([
      listMembersWithUsers(weddingId),
      listWeddingEvents(weddingId),
      listWeddingTasks(weddingId),
      rsvpCounts(weddingId),
      peopleInvitedPerEvent(weddingId),
      summaryFor(weddingId),
      vendorTotals(weddingId),
    ]);
  // Real expense totals once there's at least one (DECISIONS #39).
  const realExpenses = expenses.count > 0;
  // And for guests (DECISIONS #35).
  const realGuests = guests.totalGuests > 0;
  const members = allMembers.filter((m) => m.user !== null);
  const sample = sampleDashboard({
    weddingDate: wedding.weddingDate,
    today,
    brideName: wedding.brideName,
    groomName: wedding.groomName,
  });
  // Likewise for tasks (DECISIONS #33).
  const realTasks = tasks.length > 0;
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
        guestCount: realGuests ? (invitedPerEvent.get(event._id.toString()) ?? 0) : null,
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
    summary: {
      ...sample.summary,
      events: realEvents ? events.length : sample.summary.events,
      tasks: realTasks ? taskSummary(tasks, wedding.timeZone, today) : sample.summary.tasks,
      guests: realGuests ? guests.totalGuests : sample.summary.guests,
      totalExpensePaise: realExpenses
        ? expenses.totalExpensePaise
        : sample.summary.totalExpensePaise,
      expenseEntries: realExpenses ? expenses.count : sample.summary.expenseEntries,
      vendors: realExpenses ? vendorCount.count : sample.summary.vendors,
      rsvps: realGuests
        ? {
            pending: guests.pending,
            attending: guests.attending,
            notAttending: guests.notAttending,
          }
        : sample.summary.rsvps,
    },
    upcomingEvents: realEvents ? upcomingEvents : sample.upcomingEvents,
    upcomingTasks: realTasks
      ? upcomingTasks(tasks, allMembers, events, wedding.timeZone)
      : sample.upcomingTasks,
    sample: {
      summary: !realExpenses,
      guestSummary: !realGuests,
      taskSummary: !realTasks,
      upcomingEvents: !realEvents,
      upcomingTasks: !realTasks,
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

/** Real "Tasks completed" numbers; "due this week" = open tasks due today through 6 days on. */
function taskSummary(tasks: TaskDocument[], timeZone: string, today: string) {
  let completed = 0;
  let dueThisWeek = 0;
  for (const task of tasks) {
    if (task.status === "COMPLETED") completed += 1;
    else if (task.dueDate) {
      const days = daysBetween(today, utcToZoned(task.dueDate, timeZone).date);
      if (days >= 0 && days <= 6) dueThisWeek += 1;
    }
  }
  return { total: tasks.length, completed, dueThisWeek };
}

/** The next open tasks, already ordered by due date (undated last). */
function upcomingTasks(
  tasks: TaskDocument[],
  members: Awaited<ReturnType<typeof listMembersWithUsers>>,
  events: EventDocument[],
  timeZone: string,
): DashboardTask[] {
  const names = new Map(members.map((m) => [m._id.toString(), m.user?.name ?? null]));
  const eventNames = new Map(events.map((e) => [e._id.toString(), e.name]));
  return tasks
    .filter((task) => task.status !== "COMPLETED")
    .slice(0, TASK_PREVIEW)
    .map((task) => ({
      id: task._id.toString(),
      title: task.title,
      // Archived events aren't in the active list; the task page still shows them.
      eventName: task.eventId ? (eventNames.get(task.eventId.toString()) ?? null) : null,
      assigneeName: task.assignedMembershipId
        ? (names.get(task.assignedMembershipId.toString()) ?? null)
        : null,
      dueDate: task.dueDate ? utcToZoned(task.dueDate, timeZone).date : null,
      status: task.status,
    }));
}
