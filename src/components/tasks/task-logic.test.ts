import { describe, expect, it } from "vitest";

import type { TaskView } from "@/modules/tasks/schemas";

import {
  createPayload,
  emptyTaskForm,
  formErrorsFromServer,
  formFromTask,
  isDirty,
  patchPayload,
  validateTaskForm,
} from "./task-form";
import { NO_FILTERS, dueText, sortTasks, taskStats, visibleTasks } from "./task-format";

const IST = "Asia/Kolkata";
const TODAY = "2027-02-05";

function task(overrides: Partial<TaskView> & { id: string }): TaskView {
  return {
    title: overrides.id,
    description: null,
    priority: "MEDIUM",
    status: "TODO",
    dueDate: null,
    completedAt: null,
    createdAt: "2027-01-01T00:00:00.000Z",
    assignee: null,
    event: null,
    version: 0,
    ...overrides,
  };
}
// Midnight IST of a day, as the API stores it.
const due = (date: string) => new Date(`${date}T00:00:00+05:30`).toISOString();

const me = { membershipId: "m1", name: "Princi Sharma", role: "MANAGER" as const };
const haldi = { id: "e1", name: "Haldi", startsAt: "2027-02-12T04:30:00.000Z", archivedAt: null };

describe("task display", () => {
  it("labels due dates in the wedding's time zone", () => {
    expect(dueText(task({ id: "a", dueDate: due("2027-02-03") }), IST, TODAY)).toBe(
      "Overdue · 3 Feb",
    );
    expect(dueText(task({ id: "b", dueDate: due("2027-02-05") }), IST, TODAY)).toBe("Today");
    expect(dueText(task({ id: "c", dueDate: due("2027-02-06") }), IST, TODAY)).toBe("Tomorrow");
    expect(dueText(task({ id: "d", dueDate: due("2027-02-08") }), IST, TODAY)).toBe("8 Feb");
    expect(dueText(task({ id: "e" }), IST, TODAY)).toBe("No date");
    expect(
      dueText(task({ id: "f", dueDate: due("2027-02-03"), status: "COMPLETED" }), IST, TODAY),
    ).toBe("3 Feb");
  });

  it("counts done, due this week and overdue", () => {
    const tasks = [
      task({ id: "a", dueDate: due("2027-02-03") }),
      task({ id: "b", dueDate: due("2027-02-05") }),
      task({ id: "c", dueDate: due("2027-02-11") }),
      task({ id: "d", dueDate: due("2027-02-12") }),
      task({ id: "e", status: "COMPLETED" }),
    ];
    expect(taskStats(tasks, IST, TODAY)).toEqual({ total: 5, done: 1, dueThisWeek: 2, overdue: 1 });
  });

  it("orders open tasks by due date, undated last, then completed newest first", () => {
    const sorted = sortTasks([
      task({ id: "done-old", status: "COMPLETED", completedAt: "2027-01-01T00:00:00Z" }),
      task({ id: "undated" }),
      task({ id: "later", dueDate: due("2027-02-10") }),
      task({ id: "done-new", status: "COMPLETED", completedAt: "2027-02-01T00:00:00Z" }),
      task({ id: "sooner", dueDate: due("2027-02-06") }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(["sooner", "later", "undated", "done-new", "done-old"]);
  });

  it("filters by view, filters and search together", () => {
    const tasks = [
      task({ id: "Book DJ", assignee: me, event: haldi, priority: "HIGH" }),
      task({ id: "Order flowers", event: haldi }),
      task({ id: "Thank-you notes", status: "COMPLETED", assignee: me }),
    ];
    const show = (opts: Partial<Parameters<typeof visibleTasks>[1]>) =>
      visibleTasks(tasks, {
        tab: "all",
        filters: NO_FILTERS,
        query: "",
        myMembershipId: "m1",
        ...opts,
      }).map((t) => t.id);
    expect(show({ tab: "mine" })).toEqual(["Book DJ", "Thank-you notes"]);
    expect(show({ tab: "completed" })).toEqual(["Thank-you notes"]);
    expect(show({ filters: { ...NO_FILTERS, eventId: "none" } })).toEqual(["Thank-you notes"]);
    expect(show({ filters: { ...NO_FILTERS, assignee: "none" } })).toEqual(["Order flowers"]);
    expect(show({ filters: { ...NO_FILTERS, priority: "HIGH" } })).toEqual(["Book DJ"]);
    expect(show({ query: "haldi" })).toEqual(["Book DJ", "Order flowers"]);
    expect(show({ query: "princi", tab: "completed" })).toEqual(["Thank-you notes"]);
  });
});

describe("task form", () => {
  it("requires a title", () => {
    expect(validateTaskForm(emptyTaskForm())).toEqual({ title: "Enter what needs doing" });
    expect(validateTaskForm(emptyTaskForm({ title: "Book DJ" }))).toEqual({});
  });

  it("sends the due date as midnight in the wedding's time zone", () => {
    expect(
      createPayload(
        emptyTaskForm({ title: " Book DJ ", dueDate: "2027-02-10", eventId: "e1" }),
        IST,
      ),
    ).toEqual({
      title: "Book DJ",
      eventId: "e1",
      dueDate: "2027-02-09T18:30:00.000Z",
      priority: "MEDIUM",
      status: "TODO",
    });
  });

  it("sends only changes when editing, with nulls to clear links", () => {
    const existing = task({
      id: "x",
      title: "Book DJ",
      dueDate: due("2027-02-10"),
      assignee: me,
      event: haldi,
    });
    const initial = formFromTask(existing, IST);
    expect(initial).toMatchObject({ dueDate: "2027-02-10", assignee: "m1", eventId: "e1" });
    expect(isDirty(initial, initial)).toBe(false);
    const edited = {
      ...initial,
      assignee: "",
      eventId: "",
      dueDate: "",
      status: "IN_PROGRESS" as const,
    };
    expect(patchPayload(initial, edited, IST)).toEqual({
      assignedMembershipId: null,
      eventId: null,
      dueDate: null,
      status: "IN_PROGRESS",
    });
  });

  it("maps server field names onto the form", () => {
    expect(
      formErrorsFromServer({ assignedMembershipId: "Choose a member", eventId: "Gone" }),
    ).toEqual({
      assignee: "Choose a member",
      eventId: "Gone",
    });
  });
});
