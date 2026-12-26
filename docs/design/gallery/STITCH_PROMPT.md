# Stitch prompts: Photo gallery, guest uploads and QR code (step 10)

Paste these into the existing Stitch project "Indian Wedding Planning Dashboard",
one part at a time, so the screens match the dashboard, Events, Tasks and
Guests screens. Name them "Gallery — <state> (Desktop/Mobile)" and
"Guest Gallery — <state> (Desktop/Mobile)".

Requirements behind them: PRD 9.20–9.23, DATABASE_DESIGN §19–20 and §60–64,
SYSTEM_DESIGN §24–25 and §37–42, API_DESIGN §73–84. Photos live in Cloudflare
R2; the browser uploads them directly. Members (Admin and Manager alike) upload,
view, download and delete. Guests with the gallery link or QR code view,
download and upload; they cannot delete. No moderation queue in V1.

---

## Part 1: Members' gallery

```
Design the "Photos" page of "Make My Marriage", an Indian wedding-planning web app. Use exactly the same visual style and app shell as the existing "Ashu & Priya — Home" dashboard, "Events", "Tasks" and "Guests & RSVP" screens in this project:
- Same left sidebar (260px, white): couple name "Akshay ❤️ Princi", "14 Feb 2027 · Dehradun", menu grouped Plan / People / Money / Share / Settings. "Photos" under Share is now the active item (mauve tint) and has no "Soon" chip. Expenses, Vendors, Invitations, Website and Live stream still show "Soon". No "Family members" item. Top-right: member avatars "AS" and "PS".
- Colours: background #FBF7F5, white cards with 1px #E8DEDA border and 12px radius, text #2B2224, secondary #6B5E61, primary mauve #7D5A68. No bright red, yellow, orange or gold.
- Fonts: Fraunces for headings and big numbers; Inter for everything else. Calm and airy; the photos are the colour.

Desktop (1280px), main area max ~1140px:
1. Header: "Photos" (Fraunces, large), secondary line "Your wedding memories, from your team and your guests.", two buttons on the right: secondary "Share gallery" (QR icon) and primary "Upload photos".
2. A slim info strip: "248 photos · 61 from guests" and a small toggle "Guests can upload" (on), with the note "Guests with your gallery link or QR code can view, download and add photos."
3. Album tabs as horizontal pills with counts: "All (248)", "Mehendi (32)", "Haldi (41)", "Sangeet (58)", "Wedding (74)", "Reception (27)", "Other memories (16)". Plus a small filter "From: Everyone / Our team / Guests".
4. A photo grid: responsive masonry-feel grid of square-ish thumbnails (4–5 per row) with 8px gaps and 8px radius, grouped under the selected album. Use warm, festive Indian wedding photos (haldi splashes, mehendi hands, sangeet dancing, pheras, reception). Some thumbnails show a tiny "Guest" tag in the corner. On hover: a soft dark gradient with a checkbox (top-left) and icons for Download and Delete (top-right).
5. Selection mode: after ticking photos, a sticky bar at the bottom "3 selected · Download · Move to album · Delete · Cancel".
6. "Load more photos" button under the grid (no numbered pages).

Mobile (390px): top bar with menu button and couple name; "Photos" heading with compact "Upload" and a QR icon button; album pills scroll horizontally; 3-column grid with 4px gaps; a long-press selects photos and shows the bottom action bar.

Also design (desktop and mobile):
- Photo viewer (lightbox): full-screen dark-mauve backdrop (#1E1519 at 95%), the photo centred, left/right arrows, top bar with "Haldi · uploaded by a guest · 12 Feb" on the left and Download, Delete and Close on the right, a thin filmstrip of thumbnails at the bottom. On mobile, swipe hint and the actions in a bottom bar.
- Upload panel (desktop right-side panel ~480px; mobile full screen): large dashed drop zone "Drag photos here or choose from your device", note "JPG, PNG or WebP · up to 20 MB each · up to 50 at a time", an "Album" select (events + "Other memories"), then the selected files as a list of small thumbnails with name, size and a per-file progress bar ("Uploading 7 of 12", one failed with "Retry"), and footer "Cancel" / "Upload 12 photos".
- Empty state: soft card with a camera icon, "No photos yet", "Upload your first memories, or share the QR code so guests can add theirs.", buttons "Upload photos" and "Share gallery".
- Empty album: "No Haldi photos yet" with "Upload to Haldi".
- Delete dialog: "Delete 3 photos?", "They'll be removed for everyone, including guests. This can't be undone.", buttons "Cancel" / "Delete photos" (deep mauve-brown, not red).
- Loading skeleton grid, and error "We couldn't load your photos" with "Try again".
```

---

## Part 2: Share gallery and QR code

```
Continue in the same style as the "Photos" screens.

1. "Share your gallery" dialog (desktop centred ~560px; mobile bottom sheet):
   - A large QR code in a printable card: mauve frame, "Share the Memories 📸" (Fraunces), "Scan to upload and view photos from Akshay & Princi's wedding", the QR code, and "makemymarriage.in/gallery/…" in small text under it.
   - Buttons: "Download QR (PNG)", "Print card", "Copy link", "Share on WhatsApp".
   - Note: "This link never changes, so printed cards keep working. Anyone with it can view and add photos."
   - Two toggles: "Gallery open to guests" and "Guests can upload photos", each with a one-line explanation.
2. "Event QR codes" section in the same dialog (a second tab "By event"): a list of the wedding's events, each row with the event name and date ("Haldi · 12 Feb"), a small QR preview, and buttons "Download" and "Print". A line above explains: "Put these at each celebration. Photos scanned from the Haldi code go straight into the Haldi album." A "Download all event QR codes" link at the bottom.
3. A print preview of the event QR card: same A5 design but headed "Haldi Memories 📸", "12 February 2027 · Lawn Courtyard", "Scan to share your Haldi photos with Akshay & Princi".
4. On the members' "Photos" page, each album pill gets a tiny QR icon on hover ("QR for Haldi") that opens that event's card.
5. A print preview of the main QR card: A5 portrait, ivory background, delicate mauve border with a small floral corner motif, the couple's names, date and city, the QR code large in the centre, and "Share the Memories 📸 · Scan to upload and view our wedding photos".
Desktop and mobile versions.
```

---

## Part 3: The guest gallery (opened from the QR code, mobile first)

```
Design the guest gallery page that opens when a guest scans the wedding QR code or opens the gallery link. No login, no app sidebar. Warm and celebratory like the guest invitation page in this project ("Guest Invitation — Default & RSVP"): ivory background #FBF7F5, blush #F3E7E9, mauve #7D5A68, deep cocoa #4A3540, Fraunces for names and headings, Inter for the rest. No bright red, yellow, orange or gold.

Mobile (390px) first, plus desktop (1280px) with the grid in a centred ~1040px column.

1. Header: a short hero band with a soft festive photo, "Akshay & Princi", "Wedding memories · 12 – 14 February 2027 · Dehradun".
2. A big, friendly primary button "Add your photos" (camera icon), with "No sign-in needed" under it.
3. Album pills with counts (All, Mehendi, Haldi, Sangeet, Wedding, Reception, Other memories).
4. Photo grid (3 columns on mobile, 5 on desktop). Tapping opens the same dark viewer with a "Download" button (no delete).
5. "Load more photos" at the bottom, and a footer "Made with love on Make My Marriage".

Opened from an event QR code (e.g. Haldi):
- The hero reads "Haldi Memories" with "Akshay & Princi · 12 February 2027", the Haldi album pill is already selected, and the button says "Add your Haldi photos".
- In the upload sheet, the celebration choice shows "Haldi" pre-selected with a small "Change" link (guests can still pick another).
- If that event was removed: a gentle note "This celebration's album is no longer available — your photos will go to Other memories", and the normal gallery.

Upload flow on the phone:
- Step 1 sheet: "Add your photos", "Which celebration are these from?" as large pills (events + "Other memories" + "Not sure"), an optional "Your name (optional)" field with hint "So the couple knows who shared them", and a big "Choose photos" button that opens the phone's photo picker.
- Step 2: the chosen photos as thumbnails with a progress ring on each, a top line "Uploading 5 of 8…", and "Keep this page open until it finishes".
- Step 3 success: "Thank you, Neha! 8 photos added to Haldi 💛" with "Add more" and "See the gallery".
- Partial failure: "6 added, 2 couldn't upload" with "Try again" on the failed ones.

Also design:
- Uploads turned off: the "Add your photos" button replaced by a gentle note "The couple has paused photo uploads. You can still view and download photos."
- Gallery closed / link not valid: "This gallery isn't available", "Please check the link or QR code with the couple." Nothing else shown.
- Empty gallery: "No photos yet — be the first to share a memory!" with "Add your photos".
- Too many uploads: "You've shared a lot of photos! Please wait a little before adding more."
```
