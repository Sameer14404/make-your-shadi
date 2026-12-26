import type { DashboardView } from "./schemas";

/** `YYYY-MM-DD` plus `days`. */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * Example data for the parts of the dashboard whose features aren't built yet
 * (DECISIONS #30). Ceremonies sit around the real wedding date and tasks
 * just after today, so the preview reads like this couple's plan. Always
 * shown with a "Sample" label, never stored.
 */
export function sampleDashboard({
  weddingDate,
  today,
  brideName,
  groomName,
}: {
  weddingDate: string;
  today: string;
  brideName: string;
  groomName: string;
}): Pick<DashboardView, "summary" | "upcomingEvents" | "upcomingTasks" | "upcomingPayments"> {
  const bride = firstName(brideName);
  const groom = firstName(groomName);
  return {
    summary: {
      events: 4,
      tasks: { total: 48, completed: 32, dueThisWeek: 4 },
      guests: 320,
      rsvps: { pending: 72, attending: 236, notAttending: 12 },
      totalExpensePaise: 48_500_000,
      expenseEntries: 14,
      vendors: 8,
    },
    upcomingEvents: [
      {
        id: "sample-e1",
        name: "Mehendi & Haldi",
        date: addDays(weddingDate, -2),
        time: "11:00",
        venue: "Family courtyard",
        guestCount: 110,
      },
      {
        id: "sample-e2",
        name: "Sangeet Evening",
        date: addDays(weddingDate, -1),
        time: "19:30",
        venue: "Lakeside terrace",
        guestCount: 184,
      },
      {
        id: "sample-e3",
        name: "Baraat & Pheras",
        date: weddingDate,
        time: "16:30",
        venue: "Palace lawn",
        guestCount: 248,
      },
      {
        id: "sample-e4",
        name: "Reception Dinner",
        date: addDays(weddingDate, 1),
        time: "19:00",
        venue: "Durbar pavilion",
        guestCount: 240,
      },
    ],
    upcomingTasks: [
      {
        id: "sample-t1",
        title: "Approve mandap floral mock-up",
        eventName: "Baraat & Pheras",
        assigneeName: bride,
        dueDate: addDays(today, 2),
        status: "IN_PROGRESS",
      },
      {
        id: "sample-t2",
        title: "Send travel details to outstation guests",
        eventName: null,
        assigneeName: groom,
        dueDate: addDays(today, 5),
        status: "TODO",
      },
      {
        id: "sample-t3",
        title: "Confirm Sangeet dinner tasting",
        eventName: "Sangeet Evening",
        assigneeName: groom,
        dueDate: addDays(today, 9),
        status: "IN_PROGRESS",
      },
      {
        id: "sample-t4",
        title: "Lock baraat route and dhol timings",
        eventName: "Baraat & Pheras",
        assigneeName: groom,
        dueDate: addDays(today, 13),
        status: "TODO",
      },
      {
        id: "sample-t5",
        title: "Review pre-wedding shot list",
        eventName: null,
        assigneeName: bride,
        dueDate: addDays(today, 17),
        status: "TODO",
      },
    ],
    upcomingPayments: [
      {
        id: "sample-p1",
        vendorName: "Floral studio",
        category: "Decor",
        dueDate: addDays(today, 6),
        amountPaise: 24_000_000,
      },
      {
        id: "sample-p2",
        vendorName: "Caterers",
        category: "Food",
        dueDate: addDays(today, 14),
        amountPaise: 16_500_000,
      },
      {
        id: "sample-p3",
        vendorName: "Photographer",
        category: "Photography",
        dueDate: addDays(today, 22),
        amountPaise: 8_000_000,
      },
    ],
  };
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}
