# Stitch prompts: Task management (step 5b)

Paste these into the existing Stitch project "Indian Wedding Planning Dashboard",
one part at a time, so the screens match the dashboard ("Ashu & Priya — Home")
and the Events screens. Name the screens "Tasks — <state> (Desktop/Mobile)".

Requirements behind them: PRD 9.6, DATABASE_DESIGN §36–40, API_DESIGN tasks
section, DECISIONS #32. Tasks can be really deleted (no archive). Admins and
Managers can both manage tasks. No comments, attachments, subtasks or
dependencies in V1.

---

## Part 1: Tasks list

```
Design the "Tasks" page of "Make My Marriage", an Indian wedding-planning web app. Use exactly the same visual style and app shell as the existing "Ashu & Priya — Home" dashboard and the "Events" screens in this project:
- Same left sidebar (260px, white): couple name "Akshay ❤️ Princi", "14 Feb 2027 · Dehradun", menu grouped Plan / People / Money / Share / Settings. Plan has "Events" and "Tasks"; "Tasks" is now the active item (mauve tint). Items not built yet (Guests & RSVP, Expenses, Vendors, Invitations, Website, Photos, Live stream) show a small "Soon" chip. Settings has "Wedding details" and "Wedding members". Top-right: two small member avatars "AS" and "PS".
- Colours: background #FBF7F5, white cards with 1px #E8DEDA border and 12px radius, text #2B2224, secondary #6B5E61, primary mauve #7D5A68. Status colours as on the dashboard: To do = soft powder blue, In progress = soft sand/beige, Completed = soft sage green. No bright red, yellow, orange or gold.
- Fonts: Fraunces for headings and big numbers; Inter for everything else. Calm and airy.

Desktop (1280px), main area max ~1040px:
1. Header: "Tasks" (Fraunces, large), secondary line "Everything to get done before the big day.", primary button "+ Add task" on the right.
2. A thin progress strip: "18 of 32 done" with a slim mauve progress bar, plus two small stats: "5 due this week" and "2 overdue" (the overdue one in muted mauve-brown, not red).
3. View tabs: "All tasks (32)", "My tasks (9)", "Completed (18)".
4. A filter row: search box "Search tasks…", and four compact dropdown chips: Status, Event, Assigned to, Priority. When a filter is active the chip shows its value ("Event: Sangeet") with a small ×, and a "Clear filters" link appears.
5. The task list as a clean table-like list (rows in a white card, thin dividers). Columns: checkbox circle (tick to complete), Task (title in medium weight, one-line description in secondary text under it), Event (small tinted chip like the event cards: "Haldi", "Sangeet", "Wedding", or "General" in grey), Assigned to (small avatar + first name, or "Unassigned" in secondary text), Due date ("12 Feb", "Tomorrow", "Overdue · 3 Feb" in muted mauve-brown), Priority (small dot + "High" / "Medium" / "Low"), Status (pill: To do / In progress / Completed), and a "⋯" menu (Edit, Delete).
   Sample rows, ordered by due date, tasks without a date at the end:
   - Book mehendi artist · Haldi · Princi · Overdue · 3 Feb · High · In progress
   - Confirm sangeet choreographer · Sangeet · Akshay · Tomorrow · High · To do
   - Finalise reception menu tasting · Reception · Princi · 8 Feb · Medium · To do
   - Order haldi flowers (marigold) · Haldi · Unassigned · 10 Feb · Medium · To do
   - Collect wedding lehenga · Wedding · Princi · 11 Feb · High · To do
   - Send thank-you notes · General · Akshay · no date · Low · To do
   - Book photographer · General · Akshay · 15 Jan · High · Completed (title struck through, faded)
   Completed rows look calm and faded with the circle filled in sage.
6. Bulk-free: no multi-select; each row has its own actions.

Mobile (390px): top bar with menu button and couple name; "Tasks" heading with a compact "+ Add" button; progress strip; the three view tabs as a scrollable segmented control; a "Filters" button that opens a bottom sheet with the four filters; tasks as stacked cards (title, event chip, assignee avatar, due date, priority dot, status pill, tick circle on the left, "⋯" on the right).

Also design the EMPTY state (desktop and mobile): a calm card "No tasks yet", one line "Break the wedding into small to-dos and share them with your family.", and quick-start suggestion chips that create a task with that title: "Book venue", "Book photographer", "Finalise guest list", "Order invitations", "Book mehendi artist", "Plan sangeet performances", plus a primary "Add task" button.
And a "No tasks match these filters" state with a "Clear filters" button.
```

## Part 2: Add and edit a task

```
Using the same style, design the "Add task" form. On desktop it opens as a right-side panel (about 480px wide) over the dimmed Tasks page, exactly like the Events "Add event" panel; on mobile it is a full-screen page with a sticky bottom bar.

Fields, top to bottom:
1. "Task" (required), placeholder "e.g. Book mehendi artist".
2. "Description" (optional, multi-line), placeholder "Details, phone numbers, links…".
3. "Event" — a select listing the wedding's events in date order ("Haldi · 12 Feb", "Sangeet Night · 13 Feb", "Wedding Ceremony · 14 Feb", "Reception · 15 Feb"), with "General (no event)" first.
4. "Assign to" — a select with each wedding member as avatar + name + role ("Akshay Saini · Admin", "Princi Sharma · Manager"), plus "Unassigned". A small shortcut link "Assign to me".
5. "Due date" (optional) with quick chips "Today", "Tomorrow", "Next week", "Before the wedding (13 Feb)".
6. "Priority" — three segmented options: Low, Medium (default), High, each with its small dot.
7. "Status" — three segmented options: To do (default), In progress, Completed.
Bottom: "Cancel" (secondary) and "Save task" (primary). Title of the panel: "Add task"; when editing: "Edit task" with the task title under it, and a quiet "Delete task" text button at the bottom-left.

When opened from an event's page, the Event field is already filled with that event.

Also design these states of the form (desktop and mobile):
a. Validation error: task empty ("Enter what needs doing"). Calm mauve/brown error text with an icon, field border highlighted — no bright red.
b. Gentle notes (not errors), as soft info notes:
   - "This is after your wedding date (14 Feb 2027)." under the due date.
   - "This event was archived." under the Event field when the task is linked to an archived event (the select shows "Sangeet Night (archived)").
c. Saving: button shows a spinner and "Saving…", fields disabled.
d. Saved: panel closes, Tasks page shows a success banner "Book mehendi artist added"; the new row is softly highlighted.
e. Server error and offline banners inside the panel with "Try again", and "Someone else changed this task. Close and reopen it to see the latest." for a conflicting edit.
f. Unsaved changes dialog when closing: "Discard this task?" / "Keep editing" / "Discard".
```

## Part 3: Quick status, delete, event link, loading

```
Using the same style, design:
1. Quick status change on a row: ticking the circle marks the task Completed (row fades, title struck through, toast "Marked as done · Undo"). Clicking the status pill opens a tiny menu: To do / In progress / Completed.
2. Delete confirmation dialog (desktop and mobile): title "Delete "Order haldi flowers"?", body "This task will be removed for everyone in the wedding. This can't be undone.", buttons "Cancel" and "Delete task" (primary mauve, not red). After deleting: banner "Task deleted".
3. "My tasks" view for the signed-in member (Princi): only her tasks, header note "Tasks assigned to you".
4. "Completed" view: completed tasks with "Completed on 15 Jan" under each title.
5. Event page section (desktop and mobile): on the existing "Events — Event Detail" screen, replace the "Tasks for this event — Coming soon" box with a real "Tasks for this event" card: "3 of 5 done", a slim progress bar, the event's tasks as compact rows (tick circle, title, assignee avatar, due date), and a "+ Add task for this event" link.
6. Dashboard card: the dashboard's "Upcoming tasks" card with real tasks (next 5 not completed, by due date) and a "View all tasks" link; the "Tasks completed" summary card showing "18 / 32".
7. Loading skeleton (desktop and mobile): soft #F3ECE9 blocks for the header, progress strip, tabs, filter row and six task rows.
8. Error page: "We couldn't load your tasks" with a "Try again" button, same as the Events error page.
```
