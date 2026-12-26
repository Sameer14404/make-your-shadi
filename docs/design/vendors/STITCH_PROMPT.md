# Stitch prompts: Vendors and vendor discovery (step 8b)

Paste into the same Stitch project, one part at a time. Name screens
"Vendors — <state> (Desktop/Mobile)". Requirements: PRD 9.16 (My Vendors),
9.17 (Vendor Discovery), API_DESIGN §59–66. Make My Marriage never books or
pays vendors: no "Book now", no payment buttons, no payment schedule.

---

## Part 1: My Vendors

```
Design the "Vendors" page of "Make My Marriage", an Indian wedding-planning web app. Use exactly the same app shell, colours and fonts as the existing "Expenses", "Guests & RSVP" and "Tasks" screens in this project:
- Left sidebar (260px, white), couple "Akshay ❤️ Princi", "14 Feb 2027 · Dehradun"; "Vendors" under Money is active (mauve tint).
- Background #FBF7F5, white cards, 1px #E8DEDA border, 12px radius, text #2B2224, secondary #6B5E61, primary mauve #7D5A68. No bright red, yellow, orange or gold. Fraunces for headings and big numbers, Inter for the rest.
- The app never books or pays vendors: no "Book now", "Pay" or payment schedule anywhere.

Desktop (1280px), main area ~1040px:
1. Header "Vendors" with secondary line "The people and businesses making your wedding happen." Two tabs under it: "My vendors (8)" (active) and "Discover nearby". Primary button "+ Add vendor".
2. A slim summary strip: "8 vendors · ₹9,45,000 agreed in total · ₹4,20,000 spent so far" (spent = linked expenses).
3. Search "Search vendors…" and a Category filter chip.
4. Vendor cards in a 2-column grid. Each card: category icon in a tinted circle, vendor name (medium), category chip, contact person, phone (tap-to-call icon), email, website link, event chips ("Sangeet", "Wedding"), "Agreed ₹1,80,000" and "Spent ₹90,000" in small secondary text, and a "⋯" menu (Edit, Add expense, Archive). A small "From Google" label on vendors added from discovery.
   Sample vendors: Lens & Light Studio (Photographer), Courtyard Lawn Dehradun (Venue), Shree Caterers (Caterer), Blush by Neha (Makeup Artist), Marigold Decor (Decorator), DJ Aarav (DJ), Pandit Ramesh Joshi (Pandit), Rasa Mehendi (Mehendi Artist).
5. An "Archived (2)" collapsed link at the bottom.

Mobile (390px): same tabs as a segmented control, single-column cards, "+ Add" in the header, category filter as a chip row.
```

## Part 2: Discover nearby

```
In the same style, design the "Discover nearby" tab of the Vendors page.

Desktop:
1. Same header and tabs, "Discover nearby" active.
2. A search bar card: a category chip row to pick what to find (Photographers, Venues, Caterers, Makeup artists, Mehendi artists, Decorators, Florists, DJs, Pandits, Wedding planners), an optional text field "Or search, e.g. 'candid photographer'", and the location line "Near Dehradun, Uttarakhand · Change" (Change opens a small field to type another city or area). Primary button "Search".
3. Heading "Wedding photographers near Dehradun" and a secondary line "Results from Google. Check details with the vendor before booking."
4. Result cards in a list (or 2-column grid): business name, rating "★ 4.7 (120 reviews)" with a mauve star (not yellow), address on one line, distance "3.2 km away" where available, phone and website links where available, an "Open in Google Maps" link, and a primary small button "+ Add to my vendors". A result already in My Vendors shows a disabled "✓ In your vendors" instead.
   Samples: Lens & Light Studio ★4.8 (212), Pixel Tales Weddings ★4.6 (98), The Candid Frame ★4.9 (54), Doon Wedding Films ★4.5 (131), Shutter Stories ★4.4 (77), Frame by Riya ★4.7 (40).
5. "Show more results" button at the bottom.
6. A small "Powered by Google" attribution under the results (required by Google).

Mobile: category chips scroll sideways, location line under them, results as stacked cards with "+ Add" full width.
```

## Part 3: Add / edit vendor and add-from-discovery

```
In the same style, design:
1. "Add vendor" right drawer (480px; full-screen sheet on mobile), also used as "Edit vendor": Vendor name, Category (select: Photographer, Videographer, Venue, Caterer, Decorator, DJ, Makeup Artist, Mehendi Artist, Pandit, Choreographer, Florist, Wedding Planner, Transport, Other), Contact person, Phone (+91 prefix), Email, Address, Website, "Total agreed cost" (₹ prefix, optional, helper "What you've agreed to pay in total. Not a payment."), Related events (multi-select chips: Haldi, Mehendi, Sangeet, Wedding, Reception), Notes with "0 / 1000". Footer Cancel / "Save vendor".
2. The same drawer pre-filled after "+ Add to my vendors" from a Google result: title "Add to my vendors", a small card at the top "From Google · Lens & Light Studio · ★4.8" with name, address, phone and website filled in and editable; the user picks the category and can add the agreed cost and events.
3. Error state of the drawer: "Please enter the vendor's name." and "Enter a valid email address."
4. Archive dialog: "Archive Lens & Light Studio?" body "They'll move to Archived. Expenses linked to them are kept." Buttons "Keep vendor" / "Archive vendor".
```

## Part 4: States

```
In the same style, desktop and mobile:
1. My vendors empty: icon, "No vendors yet", "Save the photographers, caterers and decorators you've chosen, or discover some near you.", buttons "+ Add vendor" and "Discover nearby".
2. Discover before searching: friendly prompt "What are you looking for?" with the category chips large.
3. Discover no results: "No photographers found near Dehradun", "Try another category, a wider area or a different search."
4. Discover unavailable: "Vendor search isn't available right now", "Please try again in a little while. You can still add vendors yourself." with "+ Add vendor".
5. Loading skeletons for both tabs.
6. Toasts: "Lens & Light Studio added to your vendors", "Vendor saved", "Vendor archived".
```
