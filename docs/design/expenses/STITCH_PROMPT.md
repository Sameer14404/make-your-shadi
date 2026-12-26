# Stitch prompts: Expense tracker (step 8a)

Paste these into the existing Stitch project "Indian Wedding Planning Dashboard",
one part at a time, so the screens match the Guests and Tasks screens. Name the
screens "Expenses — <state> (Desktop/Mobile)".

Requirements behind them: PRD 9.15 (Expense Tracker), API_DESIGN §53–58,
DATABASE_DESIGN §55–59. It records money already spent or committed. It is
**not a budget**: no budget, remaining amount, "over budget" or variance
anywhere. Admins and Managers have the same rights. Money is in rupees,
Indian digit grouping (₹17,42,500). Expenses can really be deleted.
Linking an expense to a vendor comes with the Vendors step (8b), so these
screens have no vendor field yet.

---

## Part 1: Expenses page

```
Design the "Expenses" page of "Make My Marriage", an Indian wedding-planning web app. Use exactly the same app shell, colours and fonts as the existing "Guests & RSVP" and "Tasks" screens in this project:
- Left sidebar (260px, white) with couple name "Akshay ❤️ Princi", "14 Feb 2027 · Dehradun"; groups Plan / People / Money / Share / Settings. "Expenses" (under Money) is the active item (mauve tint). "Vendors" still shows a small "Soon" chip.
- Background #FBF7F5, white cards with 1px #E8DEDA border and 12px radius, text #2B2224, secondary #6B5E61, primary mauve #7D5A68. No bright red, yellow, orange or gold.
- Fonts: Fraunces for headings and big numbers; Inter for everything else. Calm and airy.
- Important: this is an expense tracker, NOT a budget. Never show a budget, "remaining", "over budget", percentages of a budget or progress-to-budget bars.

Desktop (1280px), main area max ~1040px:
1. Header: "Expenses" (Fraunces, large), secondary line "Everything you've spent or committed for the wedding.", primary button "+ Add expense" on the right.
2. A row of two cards:
   - Left, larger: "Total wedding expense" with the big Fraunces number "₹17,42,500", and under it in secondary text "38 expenses · last added 12 Jan".
   - Right: "By category": a calm horizontal bar list (each bar a soft mauve tint, longest = full width), sorted by amount, with amount and share of the total on the right: Venue ₹6,00,000 (34%), Catering ₹4,20,000 (24%), Photography ₹1,80,000 (10%), Clothing ₹1,65,000 (9%), Jewellery ₹1,20,000 (7%), Decoration ₹95,000 (5%), "+ 4 more" link that expands the rest. Clicking a category filters the list.
3. A filter row in a white card: search "Search expenses…", and compact dropdown chips: Category, Event, Date (This month / Last 3 months / Custom range…). Active filters show their value ("Category: Catering") and a "Clear filters" link. When filtered, a small line above the table: "Showing ₹4,20,000 across 6 expenses".
4. The expense list as a table-like card with thin dividers. Columns: Date ("12 Jan 2027"), Expense (title in medium weight, notes as one secondary line under it, truncated), Category (small tinted chip with a small icon: Venue, Catering, Photography, Videography, Decoration, Clothing, Jewellery, Entertainment, Invitations, Gifts, Travel, Makeup, Miscellaneous), Event (small chip like on Tasks: "Haldi", "Sangeet", "Wedding", or "—"), Added by (small avatar + first name), Amount (right-aligned, tabular figures, "₹1,50,000"), and a "⋯" menu (Edit, Delete).
   Sample rows, newest first:
   - 12 Jan 2027 · Photographer advance · "50% advance, balance on the day" · Photography · Wedding · Princi · ₹90,000
   - 8 Jan 2027 · Catering deposit · Catering · Reception · Akshay · ₹2,00,000
   - 5 Jan 2027 · Haldi marigold flowers · Decoration · Haldi · Princi · ₹18,500
   - 28 Dec 2026 · Bridal lehenga · Clothing · Wedding · Princi · ₹1,25,000
   - 20 Dec 2026 · Venue booking — Courtyard Lawn · Venue · — · Akshay · ₹6,00,000
   - 15 Dec 2026 · Wedding card printing (300) · Invitations · — · Akshay · ₹42,000
   A pager at the bottom: "Showing 1–20 of 38" with page numbers.

Mobile (390px): top bar with menu button and couple name; "Expenses" heading with a compact "+ Add" button; the total card full width; the category breakdown as a collapsible card ("By category ▾"); search with a "Filters" button opening a bottom sheet (Category, Event, Date); expenses as stacked cards grouped under small date headings ("12 Jan 2027"): title and amount on the first line, category chip + event chip + "by Princi" on the second, "⋯" on the right.
```

## Part 2: Add / edit expense

```
In the same style, design the "Add expense" panel opened by "+ Add expense" (and the same panel titled "Edit expense" from a row's ⋯ menu).

Desktop: a right-side drawer, 480px, over a dimmed page. Mobile: a full-height bottom sheet.
- Title "Add expense" (Fraunces) with a close ×.
- Fields:
  - "What was it for?" text field, placeholder "e.g. Photographer advance".
  - "Amount" with a fixed "₹" prefix inside the field and a large, clear number (placeholder "0"), helper text "Up to 2 decimal places". Show the amount formatted live under it in secondary text: "₹1,50,000.00".
  - "Date" date picker, defaulting to today, with quick chips "Today" and "Yesterday".
  - "Category" as a grid of selectable chips with small icons (Venue, Catering, Photography, Videography, Decoration, Clothing, Jewellery, Entertainment, Invitations, Gifts, Travel, Makeup, Miscellaneous); one selected (mauve tint + border).
  - "Event (optional)" dropdown: "No specific event", "Haldi · 12 Feb", "Sangeet · 13 Feb", "Wedding Ceremony & Pheras · 14 Feb".
  - "Notes (optional)" textarea with a "0 / 1000" counter.
- Footer: "Cancel" and primary "Save expense" ("Save changes" when editing; on edit, a quiet "Delete" text button on the left).
Also show an error state of the same panel: "Please enter what it was for." under the title field and "Enter an amount greater than ₹0." under the amount field, in muted mauve-brown, with the fields outlined in the same colour.
```

## Part 3: Delete, empty, no results, loading and error

```
In the same style, design these states, desktop and mobile:
1. Delete dialog: "Delete this expense?" with body "Photographer advance · ₹90,000 on 12 Jan 2027 will be removed from your total. This can't be undone." Buttons "Keep expense" and "Delete expense".
2. Empty state (no expenses yet): the total card shows "₹0", and below it a calm centred card with a soft rupee/wallet icon, heading "No expenses yet", text "Add what you've spent or committed — deposits, outfits, flowers — and see your wedding total in one place.", and a primary button "+ Add your first expense".
3. No results for the filters: "No expenses match your filters", "Nothing matched Catering in Haldi.", button "Clear all filters".
4. Loading skeleton: grey shimmer blocks for the two top cards and six table rows.
5. Error: "Couldn't load your expenses", "Please check your connection and try again.", button "Try again".
6. A small toast after saving: "Expense added · ₹90,000" and after deleting: "Expense deleted".
```
