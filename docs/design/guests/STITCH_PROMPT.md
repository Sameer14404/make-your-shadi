# Stitch prompts: Guests, invitation page and RSVP (step 6)

Paste these into the existing Stitch project "Indian Wedding Planning Dashboard",
one part at a time, so the screens match the dashboard, Events and Tasks screens.
Name the screens "Guests — <state> (Desktop/Mobile)" and
"Invitation — <state> (Desktop/Mobile)".

Requirements behind them: PRD 9.7–9.11 and 9.14, DATABASE_DESIGN §41–48,
API_DESIGN §39–45 and §50–52, DECISIONS #34. One guest = one invitation for a
family or group. One RSVP covers all the events the guest is invited to.
Email invitations and reminders come in step 7, so no "Send email" buttons yet.

---

## Part 1: Guest list

```
Design the "Guests & RSVP" page of "Make My Marriage", an Indian wedding-planning web app. Use exactly the same visual style and app shell as the existing "Ashu & Priya — Home" dashboard, "Events" and "Tasks" screens in this project:
- Same left sidebar (260px, white): couple name "Akshay ❤️ Princi", "14 Feb 2027 · Dehradun", menu grouped Plan / People / Money / Share / Settings. "Guests & RSVP" under People is now the active item (mauve tint) and has no "Soon" chip. Expenses, Vendors, Invitations, Website, Photos and Live stream still show "Soon". Top-right: member avatars "AS" and "PS".
- Colours: background #FBF7F5, white cards with 1px #E8DEDA border and 12px radius, text #2B2224, secondary #6B5E61, primary mauve #7D5A68. RSVP colours: Pending = soft sand/beige, Attending = soft sage green, Not attending = soft dusty-rose grey. No bright red, yellow, orange or gold.
- Fonts: Fraunces for headings and big numbers; Inter for everything else. Calm and airy.

Desktop (1280px), main area max ~1100px:
1. Header: "Guests & RSVP" (Fraunces, large), secondary line "Your guest list and who's coming.", primary button "+ Add guest" on the right.
2. RSVP summary: five small stat cards in a row — "146 invitations" (guest groups), "312 people invited" (sum of maximum party sizes), "98 attending · 214 people" (sage), "21 not attending", "27 awaiting reply" (sand). Under them a thin stacked bar showing attending / not attending / pending shares.
3. Filter row: search box "Search name, email or phone…", and dropdown chips: RSVP (Pending / Attending / Not attending), Event (Mehendi, Haldi, Sangeet, Wedding, Reception), Side (Bride's / Groom's / Both). Active filters show their value with a small × and a "Clear filters" link.
4. Guest list as a table in a white card with thin dividers. Columns: Guest (name in medium weight, email or phone in small secondary text under it), Side (small chip: "Bride's" / "Groom's" / "Both"), Invited to (up to three tiny event chips, then "+2"), Party (e.g. "4"), RSVP (pill: "Pending", "Attending · 3", "Not attending"), and on the right two icon buttons with tooltips — "Copy link" and "Share on WhatsApp" (a simple chat-bubble icon in mauve, not WhatsApp green) — plus a "⋯" menu (Edit, Delete).
   Sample rows, sorted by name:
   - Anita & Vikram Mehra · Groom's · Sangeet, Wedding, Reception · 2 · Attending · 2
   - Deepak Joshi · Bride's · Wedding · 1 · Not attending
   - Kavya Iyer · Bride's · Mehendi, Haldi, Sangeet +2 · 1 · Attending · 1
   - Meera Kapoor family · Groom's · Wedding, Reception · 5 · Pending
   - Rajesh Sharma · Both · Sangeet, Wedding, Reception · 4 · Attending · 3
   - Sunita Rawat · Bride's · Haldi, Wedding · 3 · Pending
5. Pagination under the list: "Showing 1–20 of 146" on the left, page controls on the right ("‹ 1 2 3 … 8 ›") and a "20 per page" select.
6. A small toast example: "Invitation link copied".

Mobile (390px): top bar with menu button and couple name; heading with compact "+ Add" button; the summary as a 2×2 grid; a "Filters" button opening a bottom sheet (RSVP, Event, Side) with "Show 27 guests"; guests as stacked cards (name, side chip, event chips, "Party of 4", RSVP pill, and a row with "Copy link", "WhatsApp" and "⋯"); pagination as "‹ Previous · Page 1 of 8 · Next ›".

Also design these states (desktop and mobile):
- Empty state: soft illustration-free card, "Start your guest list", "Add each family or group once — they'll get one invitation link and answer for everyone with them.", button "+ Add your first guest".
- No results: "No guests match your filters" with "Clear filters".
- Loading skeleton of the summary and rows.
- Error: "We couldn't load your guests" with "Try again".
```

---

## Part 2: Add / edit guest, sharing and delete

```
Continue in the same style as the "Guests & RSVP" screens.

1. Add guest panel (desktop: right side panel ~480px over a dimmed page; mobile: full-screen form with a sticky bottom bar). Title "Add guest". Fields:
   - "Guest or family name" (required), placeholder "e.g. Rajesh Sharma or The Kapoor family"
   - "Email" (optional), hint "Used to email the invitation later"
   - "Phone" (optional), hint "Only for your reference — share on WhatsApp yourself"
   - "Side": segmented choice Bride's / Groom's / Both (optional)
   - "How many people can come?" number stepper (− 4 +), hint "Including Rajesh. They'll choose up to this many."
   - "Invited to": checkbox list of the wedding's events with date — "Mehendi · 11 Feb", "Haldi · 12 Feb", "Sangeet · 12 Feb", "Wedding · 14 Feb", "Reception · 15 Feb", with "Select all" link. Hint "They'll only see these events on their invitation."
   - "Notes" (optional, private), hint "Only your team sees this"
   Footer: "Cancel" and primary "Save guest".
2. Edit guest panel: same fields filled in for "Rajesh Sharma", title "Edit guest". Show a read-only "RSVP" box at the top: "Attending · 3 of 4 · replied 2 Jan" (guests answer themselves; you can't change it here). Under the event list one archived event shown as "Cocktail (archived)" with a gentle note. If the party size is set below the number already attending, an inline message: "Rajesh has said 3 are coming — the party can't be smaller than 3." Footer adds a quiet "Delete guest" text button on the left.
3. Share card (opens from "Copy link" / WhatsApp on a row, or a "Share invitation" button in the edit panel): small dialog "Share Rajesh's invitation", the link in a read-only field "makemymarriage.com/invite/X7K29P…" with "Copy link", a primary "Share on WhatsApp" button, and a preview of the pre-filled message: "Namaste Rajesh! Akshay & Princi would love you to celebrate their wedding with them. Please see your invitation and let us know if you can come: <link>". Note: "Anyone with this link can see the invitation and reply for Rajesh."
4. Delete dialog: "Delete Rajesh Sharma?", "Their invitation link will stop working and their RSVP (3 attending) will be removed. This can't be undone.", buttons "Cancel" and "Delete guest" (deep mauve-brown, not red).
5. Unsaved-changes dialog: "Discard your changes?" with "Keep editing" / "Discard".
6. Gentle errors in the form: missing name ("Enter the guest's name"), invalid email, party size below 1, and a banner "Someone else updated this guest" with "Reload latest version".
Desktop and mobile versions of each.
```

---

## Part 3: The guest's invitation page and RSVP

```
Design the public invitation page a guest opens from their link (no login, no app sidebar). It must feel romantic, warm and celebratory, like a beautiful Indian wedding invitation card — still in the same mauve family: soft blush #F3E7E9, mauve #7D5A68, deep cocoa #4A3540, ivory #FBF7F5. No bright red, yellow, orange or gold. Fraunces (large, elegant, italic accents) for names and headings; Inter for details.

Mobile first (390px), and a desktop version (1280px) where the content sits in a centred ~640px card over the photo background.

1. Welcome hero (full width, ~70% of the first screen): a dreamy, softly lit AI-generated photo — an Indian couple from behind walking through a garden arch of pale pink roses and fairy lights at dusk, or hands with mehendi holding each other, gently blurred, with a soft blush-to-transparent gradient at the bottom so text reads clearly. Over it: small caps "TOGETHER WITH THEIR FAMILIES", then "Akshay & Princi" (very large Fraunces), "invite you to celebrate their wedding", and "14 February 2027 · Dehradun".
2. Personal greeting card: "Dear Rajesh Sharma," and "We would be honoured to have you and your family with us. We've saved 4 places for you." A short couple's note in italics (from the wedding's welcome message).
3. "Your celebrations": only the events this guest is invited to, as elegant cards with a thin mauve border and a tiny decorative line motif: event name (Fraunces), date "Friday, 12 February 2027", time "6:00 PM – 11:00 PM", venue "Lawn Courtyard, Hotel Madhuban" with "Open in Maps", and dress code "Indo-western, pastels" when set. Example: Sangeet, Wedding, Reception.
4. RSVP card ("Kindly reply"): one answer for all the events above. "Will you be joining us?" with two large soft choice cards: "Joyfully accept" and "Regretfully decline". If accepting: "How many of you will come?" as number chips 1 2 3 4 (only up to the allowed 4; 4 is the maximum). Primary button "Send my reply". Small line: "You can change your reply any time from this same link."
5. After replying (thank-you state): the RSVP card turns into "Thank you, Rajesh! We can't wait to celebrate with the 3 of you." with a small heart flourish and "Change my reply". A decline variant: "We'll miss you, Rajesh. Thank you for letting us know."
6. Footer: "Made with love on Make My Marriage" in small secondary text.

Also design:
- Invitation unavailable: same romantic background, "This invitation isn't available", "The link may be incomplete, or the invitation was withdrawn. Please check with the couple." No other details.
- Reply failed: inline gentle banner in the RSVP card "We couldn't send your reply. Please try again." keeping the choices selected.
- Too many replies: "Please wait a few minutes before changing your reply again."
- No events selected yet: "The couple is still finalising the celebrations. Your invitation details will appear here soon." (RSVP still available).
```
