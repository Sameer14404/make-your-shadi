# Stitch prompts: Wedding events (step 5)

Paste these into the existing Stitch project "Indian Wedding Planning Dashboard",
one part at a time, so the screens match the dashboard ("Ashu & Priya — Home").
Name the screens "Events — <state> (Desktop/Mobile)".

Requirements behind them: PRD 9.5, DATABASE_DESIGN §31–35, API_DESIGN §29–33.
Deleting an event archives it (it stays linked to tasks, guests and expenses);
archived events are read-only. Cover images come later (no uploads yet).

---

## Part 1: Events list

```
Design the "Events" page of "Make My Marriage", an Indian wedding-planning web app. Use exactly the same visual style and app shell as the existing "Ashu & Priya — Home" dashboard screen in this project:
- Same left sidebar (260px, white): couple name "Akshay ❤️ Princi", "14 Feb 2027 · Dehradun", menu grouped Plan / People / Money / Share / Settings. "Events" is now the active item (mauve tint). Items not built yet show a small "Soon" chip.
- Colours: background #FBF7F5, white cards with 1px #E8DEDA border and 12px radius, text #2B2224, secondary #6B5E61, primary mauve #7D5A68, soft pastel tints for event cards (sage green, lavender, blush pink, powder blue) like the dashboard's ceremony cards. No red, yellow, orange or gold.
- Fonts: Fraunces for headings, event names and big numbers; Inter for everything else. Calm and airy.

Desktop (1280px), main area max ~1040px:
1. Header: "Events" (Fraunces, large), secondary line "4 events · 12–15 February 2027", primary button "+ Add event" on the right.
2. A thin day-by-day timeline. Each day is a group with a date heading ("Friday, 12 February") and its events as wide cards:
   - Mehendi & Haldi · 11:00 AM – 3:00 PM · Family courtyard, Dehradun · Dress code: Yellow & green · small "Mehendi" type chip.
   - Sangeet Evening · 7:30 PM – 11:30 PM · Lakeside terrace · Dress code: Indo-western.
   - Baraat & Pheras (on the wedding day: a small "Wedding day" heart badge on the day heading) · 4:30 PM – 10:00 PM · Palace lawn.
   - Reception Dinner · 7:00 PM onwards · Durbar pavilion.
   Each card: event name (Fraunces), time range, venue and address on one line with a map-pin icon, dress code with a hanger/shirt icon, and a "⋯" menu (Edit, Delete) on the right. Cards use the soft tints.
3. Above the list on the right: a small toggle "Show archived".

Mobile (390px): top bar with menu button and couple name; "Events" heading with a compact "+ Add" button; day groups stacked; cards full width; the "⋯" menu stays on each card.

Also design the EMPTY state (desktop and mobile): a calm illustration-free card "Plan your celebrations", one line "Add the ceremonies of your wedding — each can have its own time, venue and dress code.", and a grid of quick-start chips: Roka, Engagement, Mehendi, Haldi, Sangeet, Cocktail, Wedding, Reception, and "+ Custom event". Tapping a chip starts a new event of that type.
```

## Part 2: Add and edit an event

```
Using the same style, design the "Add event" form. On desktop it opens as a right-side panel (about 480px wide) over the dimmed Events page; on mobile it is a full-screen page with a sticky bottom bar.

Fields, top to bottom:
1. "Type" — a wrap of selectable chips: Roka, Engagement, Mehendi, Haldi, Sangeet, Cocktail, Wedding, Reception, Custom. Choosing one fills the name (editable).
2. "Event name" (required), e.g. "Mehendi & Haldi".
3. "Date" (required) and, on one row, "Start time" (required) and "End time" (optional). Helper text under the times: "Times are in India Standard Time (the wedding's time zone)."
4. "Venue name" and "Address" (both optional), with a map-pin icon in the address field.
5. "Dress code" (optional), placeholder "e.g. Pastels / Traditional".
6. "Description" (optional, multi-line), placeholder "Anything guests or family should know".
Bottom: "Cancel" (secondary) and "Save event" (primary). Title of the panel: "Add event"; when editing: "Edit event" with the event name under it.

Also design these states of the form (desktop and mobile):
a. Validation errors: name empty ("Enter the event name"), end time before start ("End time must be after the start time"). Errors in calm mauve/brown text with an icon, field borders highlighted — no bright red.
b. Gentle warnings (not errors), shown as soft info notes above the buttons:
   - "This is after your wedding date (14 Feb 2027). Is that right?"
   - "No venue yet — you can add it later."
c. Saving: button shows a spinner and "Saving…", fields disabled.
d. Saved: panel closes and the Events page shows a success banner "Mehendi & Haldi added" at the top; the new card is softly highlighted.
e. Server error and offline banners inside the panel with "Try again".
f. Unsaved changes dialog when closing: "Discard this event?" / "Keep editing" / "Discard".
```

## Part 3: Delete (archive), archived view, loading

```
Using the same style, design:
1. Delete confirmation dialog (desktop and mobile): title "Delete Sangeet Evening?", body "It will be archived: it disappears from your plan and invitations, but tasks, guests and expenses linked to it keep their history.", buttons "Keep event" and "Delete event" (primary mauve, not red).
2. After deleting: banner "Sangeet Evening was archived" on the Events page.
3. "Show archived" turned on: archived events appear faded at the end of their day with a small "Archived" chip and no "⋯" menu (they are read-only).
4. Loading skeleton (desktop and mobile): soft #F3ECE9 blocks for the header, two day headings and four event cards.
5. Event detail (optional, desktop and mobile): clicking a card opens its details — name, type chip, full date and time range, venue with address and a "Open in Maps" link, dress code, description — with "Edit" and "Delete" actions, and two placeholder sections "Tasks for this event" and "Guests invited" marked "Coming soon".
```
