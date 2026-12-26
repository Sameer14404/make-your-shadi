# Stitch prompts: Email invitations and RSVP reminders (step 7)

Paste these into the existing Stitch project "Indian Wedding Planning Dashboard",
one part at a time, so the screens match the "Guests & RSVP" screens already
there. Name the screens "Invitations — <state> (Desktop/Mobile)".

Requirements behind them: PRD 9.12 (email invitations) and 9.13 (RSVP
reminders), API_DESIGN §46–49 and the email-batch endpoints,
DATABASE_DESIGN §66–75 (email jobs), DECISIONS #6 (cron) and the step 6
decisions (copying or WhatsApp sharing never marks an invitation "sent").
Reminders are sent by hand only: no automatic schedules in V1. Admins and
Managers can both send. Guests without an email address can't be emailed
and are skipped, never failed.

---

## Part 1: Guest list with email status and sending actions

```
Update the "Guests & RSVP" page of "Make My Marriage" (Indian wedding-planning web app). Keep exactly the same app shell, colours and fonts as the existing "Guests & RSVP" screens in this project:
- Left sidebar (260px, white) with couple name "Akshay ❤️ Princi", "14 Feb 2027 · Dehradun"; "Guests & RSVP" is the active item (mauve tint).
- Background #FBF7F5, white cards with 1px #E8DEDA border and 12px radius, text #2B2224, secondary #6B5E61, primary mauve #7D5A68. Status colours: Pending = soft sand, Attending = soft sage, Declined = soft grey-rose. No bright red, yellow, orange or gold.
- Fonts: Fraunces for headings and numbers; Inter for everything else.

Desktop (1280px):
1. Header unchanged ("Guests & RSVP", "+ Add guest"), but next to "+ Add guest" add a secondary button "Send invitations" with a mail icon and a small chevron. Its menu: "Email everyone not yet invited (38)", "Remind pending guests (21)", "Email selected guests…".
2. Summary cards unchanged (Total invited, Attending, Pending, Declined), plus a slim fifth strip under them: "Invitations emailed: 112 of 150 · 38 not sent · 6 have no email".
3. The guest table gets:
   - a checkbox column on the left (select rows; a header checkbox selects the page),
   - a new "Invitation" column: "Emailed 2 Feb" (small sage mail-check icon), "Not sent" (secondary text), "No email" (faded, with a tiny info icon), "Reminded 9 Feb · 2×" under it in small secondary text when reminders were sent, or "Failed — retry" in muted mauve-brown,
   - the row actions: "Copy link", "Share on WhatsApp" stay; add a "⋯" menu with "Email invitation" (or "Resend invitation" when already emailed), "Send RSVP reminder" (only for Pending guests with an email), Edit, Delete.
4. When rows are selected, a calm sticky bar appears above the table: "3 selected · Email invitation · Send reminder · Clear".
   Sample rows: Rohan Malhotra (Groom's side, party 2 of 2, Attending, Emailed 2 Feb); Ananya Iyer (Bride's side, 1 of 3, Pending, Emailed 2 Feb, Reminded 9 Feb · 1×); Vikram Rao (Groom's, 0 of 4, Pending, Not sent); Meera Kapoor (Bride's, Declined, Emailed 2 Feb); Kabir Singh (Groom's, Pending, No email); Sana Qureshi (Bride's, Pending, Failed — retry).

Mobile (390px): guest cards show a small invitation line ("Emailed 2 Feb", "Not sent", "No email") under the RSVP pill; "Send invitations" becomes an icon button next to "+ Add guest" that opens a bottom sheet with the same three choices; long-press or a "Select" link enables checkboxes and a bottom action bar.
```

## Part 2: Send invitations dialog (confirm before sending)

```
In the same style, design the "Send invitations" dialog opened from the menu.

Desktop: centred modal, 560px.
- Title "Email invitations" (Fraunces), subtitle "Each guest gets their own personal RSVP link."
- Who receives it, as radio cards: "Everyone not yet invited — 38 guests" (selected), "All pending guests — 21 guests", "Selected guests — 3 guests" (disabled when nothing is selected).
- A soft info note: "6 guests have no email address and will be skipped. You can still share their link on WhatsApp."
- A preview card titled "Preview" showing the email as a guest sees it (subject line "You're invited: Akshay & Princi · 14 Feb 2027", and a small thumbnail of the email from Part 5), with a link "Open full preview".
- Optional "Personal note (optional)" textarea, 300 characters, placeholder "We'd love to celebrate with you…".
- Footer: "Cancel" and primary "Send 38 emails".
Also a second state of the same dialog for resending to one guest: "Resend invitation to Rohan Malhotra?" with "Last emailed 2 Feb" and buttons "Cancel" / "Resend".

Mobile: the same as a bottom sheet, full width buttons, preview collapsed behind "Preview email".
```

## Part 3: Remind pending guests dialog

```
In the same style, design "Remind pending guests".
- Title "Send RSVP reminders", subtitle "A gentle nudge to guests who haven't replied yet."
- Count line: "21 pending guests · 17 have an email". Below, small secondary text: "4 were reminded in the last 24 hours and will be skipped."
- Preview card of the reminder email (subject "Reminder: please reply for Akshay & Princi's wedding").
- Footer: "Cancel" and primary "Send 13 reminders".
Single-guest variant: "Send a reminder to Ananya Iyer?" with "Last reminded 9 Feb (1 reminder sent)".
Mobile: bottom sheet.
```

## Part 4: Sending progress and results

```
In the same style, design the states after the user presses Send:
1. A progress banner at the top of the Guests page (not blocking): mail icon, "Sending invitations… 120 of 437 sent" with a slim mauve progress bar and secondary text "You can leave this page; sending continues in the background."
2. Finished, all good: sage banner "All 437 invitations were sent." with a "Dismiss" link.
3. Finished with some failures: soft rose banner "430 sent · 7 couldn't be delivered." with buttons "Retry failed" and "View guests" (filters the list to Failed).
4. A small toast for single sends: "Invitation emailed to Rohan Malhotra" / "Reminder sent to Ananya Iyer".
5. An error toast: "Couldn't send the email. Please try again."
6. An empty state inside the dialog when nobody qualifies: "Everyone with an email has already been invited." with only a "Close" button.
Desktop and mobile versions.
```

## Part 5: The emails themselves

```
Design two HTML emails for "Make My Marriage" in the same mauve & cocoa style, 600px wide, single column, centred, white card on #FBF7F5, as they'd look in Gmail. Use Fraunces-like serif for the couple names and a clean sans for the rest. Keep it elegant, Indian-wedding warm but minimal (a thin floral line or small mandala ornament is fine, no heavy images).

1. Invitation email:
   - Small line "You're invited"
   - "Akshay & Princi" (large serif)
   - "Saturday, 14 February 2027 · Dehradun"
   - Greeting "Dear Ananya," and a short message: "We would be honoured to have you with us as we celebrate our wedding. Please let us know if you can join."
   - An optional personal note in a soft tinted box with the couple's quote.
   - The events this guest is invited to as a small list: "Haldi · Fri 12 Feb, 10:00 AM", "Wedding Ceremony & Pheras · Sun 14 Feb, 7:00 PM".
   - A big mauve button "View invitation & RSVP".
   - Footer in small secondary text: "This invitation was sent by Akshay & Princi using Make My Marriage. If the button doesn't work, open this link: …"
2. Reminder email: same layout, line "A gentle reminder", text "We haven't heard from you yet — please let us know by 1 February if you can join us.", the same button "Reply to the invitation".
Show each email also at mobile width (375px).
```
