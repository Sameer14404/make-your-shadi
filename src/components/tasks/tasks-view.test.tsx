// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TaskView } from "@/modules/tasks/schemas";

import { TasksView } from "./tasks-view";

const router = { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() };
vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/tasks" }));

const IST = "Asia/Kolkata";
const princi = { membershipId: "m1", name: "Princi Sharma", role: "MANAGER" as const };
const akshay = { membershipId: "m2", name: "Akshay Saini", role: "ADMIN" as const };
const haldiEvent = { id: "e".repeat(24), name: "Haldi", startsAt: "2027-02-12T04:30:00.000Z" };

const base = {
  description: null,
  priority: "MEDIUM" as const,
  status: "TODO" as const,
  dueDate: null,
  completedAt: null,
  createdAt: "2027-01-01T00:00:00.000Z",
  assignee: null,
  event: null,
  version: 0,
};
const mehendi: TaskView = {
  ...base,
  id: "a".repeat(24),
  title: "Book mehendi artist",
  priority: "HIGH",
  status: "IN_PROGRESS",
  dueDate: "2027-02-02T18:30:00.000Z", // 3 Feb IST: overdue
  assignee: princi,
  event: { ...haldiEvent, archivedAt: null },
};
const notes: TaskView = {
  ...base,
  id: "b".repeat(24),
  title: "Send thank-you notes",
  assignee: akshay,
};
const photographer: TaskView = {
  ...base,
  id: "c".repeat(24),
  title: "Book photographer",
  status: "COMPLETED",
  completedAt: "2027-01-15T06:00:00.000Z",
};

function json(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const show = (tasks: TaskView[], extra: Partial<Parameters<typeof TasksView>[0]> = {}) =>
  render(
    <TasksView
      initialTasks={tasks}
      members={[akshay, princi]}
      events={[haldiEvent]}
      myMembershipId="m1"
      myName="Princi Sharma"
      timeZone={IST}
      today="2027-02-05"
      weddingDate="2027-02-14"
      {...extra}
    />,
  );

const rows = () =>
  within(screen.getByRole("list", { name: "Tasks" }))
    .getAllByRole("listitem")
    .map((li) => li.getAttribute("aria-label"));

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
  Object.defineProperty(navigator, "onLine", { value: true, configurable: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("TasksView", () => {
  it("shows progress, open tasks first and the overdue date", () => {
    show([photographer, notes, mehendi]);
    expect(screen.getByText("1 of 3 done")).toBeInTheDocument();
    expect(screen.getByText("1 overdue")).toBeInTheDocument();
    expect(rows()).toEqual(["Book mehendi artist", "Send thank-you notes", "Book photographer"]);
    const row = screen.getByRole("listitem", { name: "Book mehendi artist" });
    expect(row).toHaveTextContent("Overdue · 3 Feb");
    expect(row).toHaveTextContent("Haldi");
    expect(row).toHaveTextContent("Princi");
  });

  it("switches views and filters", () => {
    show([photographer, notes, mehendi]);
    fireEvent.click(screen.getByRole("tab", { name: "My tasks (1)" }));
    expect(rows()).toEqual(["Book mehendi artist"]);
    expect(screen.getByText("Everything assigned to Princi Sharma.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: "Completed (1)" }));
    expect(rows()).toEqual(["Book photographer"]);
    fireEvent.click(screen.getByRole("tab", { name: /All tasks/ }));

    fireEvent.change(screen.getByRole("searchbox", { name: "Search tasks" }), {
      target: { value: "fireworks" },
    });
    expect(screen.getByText("No tasks match your filters")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear all filters" }));
    expect(rows()).toHaveLength(3);
  });

  it("starts empty with suggestions that prefill the form", () => {
    show([]);
    fireEvent.click(screen.getByRole("button", { name: "Book venue" }));
    const panel = screen.getByRole("dialog", { name: "Add task" });
    expect(within(panel).getByLabelText("Task")).toHaveValue("Book venue");
  });

  it("opens the form for an event when asked", () => {
    show([], { startWith: { eventId: haldiEvent.id } });
    const panel = screen.getByRole("dialog", { name: "Add task" });
    expect(within(panel).getByLabelText("Event")).toHaveValue(haldiEvent.id);
  });

  it("adds a task with a quick due date", async () => {
    const created: TaskView = {
      ...base,
      id: "d".repeat(24),
      title: "Order marigolds",
      assignee: princi,
    };
    vi.mocked(fetch).mockResolvedValue(json(201, { data: created }));
    show([notes]);
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    const panel = screen.getByRole("dialog", { name: "Add task" });
    fireEvent.click(within(panel).getByRole("button", { name: "Save task" }));
    expect(within(panel).getByText("Enter what needs doing")).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();

    fireEvent.change(within(panel).getByLabelText("Task"), {
      target: { value: "Order marigolds" },
    });
    fireEvent.click(within(panel).getByRole("button", { name: "Assign to me" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Tomorrow" }));
    fireEvent.click(within(panel).getByRole("radio", { name: "High" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Save task" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]!.body))).toEqual({
      title: "Order marigolds",
      assignedMembershipId: "m1",
      dueDate: "2027-02-05T18:30:00.000Z",
      priority: "HIGH",
      status: "TODO",
    });
    expect(screen.getByText("Order marigolds added")).toBeInTheDocument();
    expect(rows()).toContain("Order marigolds");
  });

  it("notes a due date after the wedding", () => {
    show([notes]);
    fireEvent.click(screen.getByRole("button", { name: "Add task" }));
    const panel = screen.getByRole("dialog", { name: "Add task" });
    fireEvent.change(within(panel).getByLabelText("Due date (optional)"), {
      target: { value: "2027-02-20" },
    });
    expect(within(panel).getByText(/after your wedding day \(14 Feb\)/)).toBeInTheDocument();
  });

  it("ticks a task done and can undo it", async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        json(200, { data: { ...notes, status: "COMPLETED", completedAt: "2027-02-05T00:00:00Z" } }),
      )
      .mockResolvedValueOnce(json(200, { data: notes }));
    show([notes]);
    fireEvent.click(screen.getByRole("checkbox", { name: "Mark as done: Send thank-you notes" }));
    expect(await screen.findByText("Marked as completed")).toBeInTheDocument();
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]!.body))).toEqual({
      status: "COMPLETED",
    });
    expect(screen.getByText("1 of 1 done")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(screen.getByText("0 of 1 done")).toBeInTheDocument());
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[1][1]!.body))).toEqual({ status: "TODO" });
  });

  it("puts the task back if the status change fails", async () => {
    vi.mocked(fetch).mockResolvedValue(
      json(500, { error: { code: "INTERNAL_ERROR", message: "x" } }),
    );
    show([notes]);
    fireEvent.click(screen.getByRole("checkbox", { name: /Mark as done/ }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    expect(screen.getByText("0 of 1 done")).toBeInTheDocument();
  });

  it("reloads the latest version after a clash", async () => {
    const theirs: TaskView = { ...notes, title: "Send thank-you cards" };
    vi.mocked(fetch)
      .mockResolvedValueOnce(json(409, { error: { code: "CONFLICT", message: "x" } }))
      .mockResolvedValueOnce(json(200, { data: theirs }));
    show([notes]);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Send thank-you notes" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Edit" }));
    const panel = screen.getByRole("dialog", { name: /Edit task/ });
    fireEvent.click(within(panel).getByRole("radio", { name: "High" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Save changes" }));
    expect(await within(panel).findByText(/Someone else updated this task/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(within(panel).getByRole("button", { name: "Reload latest version" }));
    });
    expect(within(panel).getByLabelText("Task")).toHaveValue("Send thank-you cards");
    expect(within(panel).getByRole("radio", { name: "Medium" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("deletes after confirming", async () => {
    vi.mocked(fetch).mockResolvedValue(json(200, { success: true }));
    show([mehendi, notes]);
    fireEvent.click(screen.getByRole("button", { name: "Actions for Book mehendi artist" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete “Book mehendi artist”?" });
    expect(dialog).toHaveTextContent("and from Haldi");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete task" }));
    expect(await screen.findByText("Task deleted")).toBeInTheDocument();
    expect(rows()).toEqual(["Send thank-you notes"]);
    expect(vi.mocked(fetch).mock.calls[0][1]!.method).toBe("DELETE");
  });
});
