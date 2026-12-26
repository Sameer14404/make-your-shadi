// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ExpenseSummary, ExpenseView } from "@/modules/expenses/schemas";

import { ExpensesView } from "./expenses-view";

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/expenses" }));

const haldi = { id: "e".repeat(24), name: "Haldi", startsAt: "2027-02-12T04:30:00.000Z" };
const advance: ExpenseView = {
  id: "a".repeat(24),
  title: "Photographer advance",
  amountPaise: 9_000_000,
  currency: "INR",
  expenseDate: "2027-01-12",
  category: "PHOTOGRAPHY",
  event: { id: haldi.id, name: "Haldi" },
  vendor: null,
  notes: "50% advance",
  addedBy: { membershipId: "m1", name: "Princi Sharma" },
  createdAt: "2027-01-12T06:00:00.000Z",
  version: 0,
};
const venue: ExpenseView = {
  ...advance,
  id: "b".repeat(24),
  title: "Venue booking",
  amountPaise: 60_000_000,
  expenseDate: "2026-12-20",
  category: "VENUE",
  event: null,
  notes: null,
  addedBy: null,
};
const summaryOf = (list: ExpenseView[]): ExpenseSummary => ({
  totalExpensePaise: list.reduce((sum, e) => sum + e.amountPaise, 0),
  currency: "INR",
  count: list.length,
  byCategory: list
    .map((e) => ({ category: e.category, amountPaise: e.amountPaise, count: 1 }))
    .sort((a, b) => b.amountPaise - a.amountPaise),
  lastAddedAt: list.length ? "2027-01-12T06:00:00.000Z" : null,
});

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const show = (list: ExpenseView[]) =>
  render(
    <ExpensesView
      initialList={{ data: list, total: list.length }}
      initialSummary={summaryOf(list)}
      events={[haldi]}
      vendors={[]}
      timeZone="Asia/Kolkata"
      today="2027-01-14"
    />,
  );

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  router.replace.mockReset();
});

/** Answers the list and both summaries for one set of expenses. */
function serve(list: ExpenseView[], all = list) {
  fetchMock.mockImplementation(async (url: string) => {
    if (url.startsWith("/api/expenses/summary?")) return json(200, { data: summaryOf(list) });
    if (url.startsWith("/api/expenses/summary")) return json(200, { data: summaryOf(all) });
    return json(200, {
      data: list,
      pagination: { page: 1, limit: 20, total: list.length, totalPages: 1 },
    });
  });
}

describe("ExpensesView", () => {
  it("shows the total in rupees, the category split and the list", () => {
    show([advance, venue]);
    expect(screen.getByRole("region", { name: "Total wedding expense" })).toHaveTextContent(
      "₹6,90,000",
    );
    const split = screen.getByRole("region", { name: "By category" });
    expect(split).toHaveTextContent("Venue₹6,00,000 (87%)");
    expect(split).toHaveTextContent("Photography₹90,000 (13%)");
    const rows = within(screen.getByRole("list", { name: "Expenses" })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Photographer advance");
    expect(rows[0]).toHaveTextContent("Haldi");
    expect(rows[1]).toHaveTextContent("Former member");
    expect(screen.queryByText(/budget/i)).toBeNull();
  });

  it("shows the empty state with no expenses", () => {
    show([]);
    expect(screen.getByText("No expenses yet")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Total wedding expense" })).toHaveTextContent("₹0");
    fireEvent.click(screen.getByRole("button", { name: /Add your first expense/ }));
    expect(screen.getByRole("dialog", { name: "Add expense" })).toBeInTheDocument();
  });

  it("filters by category from the breakdown, with the filtered total", async () => {
    show([advance, venue]);
    serve([venue], [advance, venue]);
    fireEvent.click(
      within(screen.getByRole("region", { name: "By category" })).getByRole("button", {
        name: /Venue/,
      }),
    );
    await waitFor(() =>
      expect(screen.getByText(/across 1 expense$/)).toHaveTextContent("Showing ₹6,00,000"),
    );
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("category=VENUE"))).toBe(true);
    expect(
      within(screen.getByRole("list", { name: "Expenses" })).getAllByRole("listitem"),
    ).toHaveLength(1);
  });

  it("validates the form, then saves rupees as paise", async () => {
    show([]);
    fireEvent.click(screen.getAllByRole("button", { name: /Add expense/ })[0]!);
    const dialog = screen.getByRole("dialog", { name: "Add expense" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Save expense" }));
    expect(dialog).toHaveTextContent("Enter an amount greater than ₹0.");
    expect(dialog).toHaveTextContent("Please enter what it was for.");
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText("Amount"), { target: { value: "1,50,000.50" } });
    expect(dialog).toHaveTextContent("₹1,50,000.50");
    fireEvent.change(within(dialog).getByLabelText("What was it for?"), {
      target: { value: "Catering deposit" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Catering" }));
    const saved = {
      ...advance,
      id: "c".repeat(24),
      title: "Catering deposit",
      amountPaise: 15_000_050,
      category: "CATERING" as const,
    };
    fetchMock.mockImplementationOnce(async () => json(201, { data: saved }));
    serve([saved]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Save expense" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/expenses");
    expect(JSON.parse(String(init.body))).toEqual({
      title: "Catering deposit",
      amountPaise: 15_000_050,
      expenseDate: "2027-01-14",
      category: "CATERING",
    });
    expect(await screen.findByText("Expense added · ₹1,50,000.50")).toBeInTheDocument();
  });

  it("asks before deleting and then refreshes the total", async () => {
    show([advance, venue]);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Venue booking" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete this expense?" });
    expect(dialog).toHaveTextContent("Venue booking · ₹6,00,000 on 20 Dec 2026 will be removed");
    fetchMock.mockImplementationOnce(async () => json(200, { success: true }));
    serve([advance]);
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete expense" }));
    expect(await screen.findByText("Expense deleted")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("region", { name: "Total wedding expense" })).toHaveTextContent(
        "₹90,000",
      ),
    );
    expect(fetchMock.mock.calls[0]![1].method).toBe("DELETE");
  });

  it("shows an error with Try again when loading fails", async () => {
    show([advance]);
    fetchMock.mockImplementation(async () => json(500, { error: { code: "INTERNAL_ERROR" } }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Search expenses" }), {
      target: { value: "photo" },
    });
    expect(
      await screen.findByText("Couldn't load your expenses", {}, { timeout: 2000 }),
    ).toBeInTheDocument();
    serve([advance]);
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    await waitFor(() => expect(screen.queryByText("Couldn't load your expenses")).toBeNull());
  });
});
