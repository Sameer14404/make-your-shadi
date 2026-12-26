import type { Role } from "@/modules/memberships/roles";

/**
 * GET /api/dashboard (API_DESIGN §20, DECISIONS #30). The countdown, wedding
 * and members are real. Until their steps ship, the summary and both lists
 * are clearly labelled samples: `sample` says which parts are.
 */

export type TaskStatus = "TODO" | "IN_PROGRESS" | "COMPLETED";

export type DashboardEvent = {
  id: string;
  name: string;
  /** Local date and time in the wedding's time zone. */
  date: string;
  time: string;
  venue: string | null;
  /** People invited to it; null on samples' real events before any guest exists. */
  guestCount: number | null;
};

export type DashboardTask = {
  id: string;
  title: string;
  eventName: string | null;
  assigneeName: string | null;
  /** Local date in the wedding's time zone, or null. */
  dueDate: string | null;
  status: TaskStatus;
};

export type DashboardPayment = {
  id: string;
  vendorName: string;
  category: string;
  dueDate: string;
  amountPaise: number;
};

export type DashboardMember = { membershipId: string; name: string; role: Role };

export type DashboardView = {
  role: Role;
  wedding: {
    title: string;
    brideName: string;
    groomName: string;
    place: string | null;
    timeZone: string;
  };
  countdown: { weddingDate: string; today: string; daysRemaining: number };
  members: { count: number; preview: DashboardMember[] };
  summary: {
    events: number;
    tasks: { total: number; completed: number; dueThisWeek: number };
    guests: number;
    rsvps: { pending: number; attending: number; notAttending: number };
    totalExpensePaise: number;
    expenseEntries: number;
    vendors: number;
  };
  upcomingEvents: DashboardEvent[];
  upcomingTasks: DashboardTask[];
  upcomingPayments: DashboardPayment[];
  /** Which parts are examples, not the wedding's data. */
  sample: {
    /** The expenses card. */
    summary: boolean;
    /** The "Guests & RSVP" card. */
    guestSummary: boolean;
    /** The "Tasks completed" card. */
    taskSummary: boolean;
    upcomingEvents: boolean;
    upcomingTasks: boolean;
    upcomingPayments: boolean;
  };
};
