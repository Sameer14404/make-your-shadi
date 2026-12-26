// @vitest-environment happy-dom
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { sampleDashboard } from "@/modules/dashboard/sample";
import type { DashboardView } from "@/modules/dashboard/schemas";

import { WeddingDashboard } from "./dashboard-view";

function view(overrides: Partial<DashboardView> = {}): DashboardView {
  return {
    role: "ADMIN",
    wedding: {
      title: "Akshay ❤️ Princi",
      brideName: "Princi",
      groomName: "Akshay",
      place: "Dehradun, Uttarakhand",
      timeZone: "Asia/Kolkata",
    },
    countdown: { weddingDate: "2027-02-14", today: "2026-12-26", daysRemaining: 50 },
    members: { count: 2, preview: [] },
    ...sampleDashboard({
      weddingDate: "2027-02-14",
      today: "2026-12-26",
      brideName: "Princi",
      groomName: "Akshay",
    }),
    sample: {
      summary: true,
      guestSummary: true,
      taskSummary: true,
      upcomingEvents: true,
      upcomingTasks: true,
      upcomingPayments: true,
    },
    ...overrides,
  };
}

describe("WeddingDashboard", () => {
  it("shows the real countdown, date and place", () => {
    render(<WeddingDashboard data={view()} />);
    expect(screen.getByRole("heading", { level: 1, name: "Wedding overview" })).toBeInTheDocument();
    expect(screen.getByText("50 days to go")).toBeInTheDocument();
    expect(
      screen.getByText(/Sunday, 14 February 2027 · Dehradun, Uttarakhand/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edit details/ })).toHaveAttribute(
      "href",
      "/settings/wedding",
    );
  });

  it("labels every preview card as Sample and explains why", () => {
    render(<WeddingDashboard data={view()} />);
    expect(screen.getByText(/Cards marked/)).toHaveTextContent("aren't your data");
    for (const name of ["Total expenses", "Guests & RSVP", "Tasks completed"]) {
      expect(within(screen.getByRole("region", { name })).getByText("Sample")).toBeInTheDocument();
    }
    for (const name of ["Ceremonies & events", "Upcoming payments", "Upcoming tasks"]) {
      expect(within(screen.getByRole("region", { name })).getByText("Sample")).toBeInTheDocument();
    }
    expect(screen.getByText("₹4,85,000")).toBeInTheDocument();
    expect(screen.getByText("Mehendi & Haldi")).toBeInTheDocument();
  });

  it("drops the labels once the data is real", () => {
    render(
      <WeddingDashboard
        data={view({
          sample: {
            summary: false,
            guestSummary: false,
            taskSummary: false,
            upcomingEvents: false,
            upcomingTasks: false,
            upcomingPayments: false,
          },
        })}
      />,
    );
    expect(screen.queryByText("Sample")).not.toBeInTheDocument();
    expect(screen.queryByText(/Cards marked/)).not.toBeInTheDocument();
  });

  it("shows the wedding day and afterwards", () => {
    const { rerender } = render(
      <WeddingDashboard
        data={view({
          countdown: { weddingDate: "2027-02-14", today: "2027-02-14", daysRemaining: 0 },
        })}
      />,
    );
    expect(screen.getByText("Today's the day!")).toBeInTheDocument();
    rerender(
      <WeddingDashboard
        data={view({
          countdown: { weddingDate: "2027-02-14", today: "2027-02-20", daysRemaining: -6 },
        })}
      />,
    );
    expect(screen.getByText("Married 6 days ago")).toBeInTheDocument();
  });

  it("filters tasks by status", () => {
    render(<WeddingDashboard data={view()} />);
    const tasks = screen.getByRole("region", { name: "Upcoming tasks" });
    const table = within(tasks).getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(6); // header + 5

    fireEvent.click(within(tasks).getAllByRole("button", { name: "In progress" })[0]);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(tasks).getAllByRole("button", { name: "In progress" })[0]).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
