# Stitch prompts: Wedding website (step 9)

Paste into the same Stitch project, one part at a time. Name screens
"Wedding site — <section/state> (Desktop/Mobile)" and "Website settings — <state>".
Requirements: PRD 9.18–9.19, API_DESIGN §67–72. One public page per wedding,
shared with everyone; no login, no RSVP form, no guest names, no prices.
The look: warm, welcoming and traditional Indian, built around beautiful
photos of the couple.

---

## Part 1: The public wedding website (the main design)

```
Design a public wedding website for an Indian wedding, opened from a link shared on WhatsApp: makemymarriage.com/w/princi-akshay-14022027. Mobile first (390px), plus desktop (1280px). It must feel warm, welcoming and traditionally Indian, like a beautiful printed wedding card come to life, and be built around large, beautiful photos of the couple. No app sidebar or app navigation.

Style:
- Colours: ivory and warm cream backgrounds, deep maroon and rich rose for headings and accents, marigold orange and soft gold used sparingly for ornaments and small highlights, a hint of mehendi green. Elegant, not loud.
- Ornaments: fine mandala and paisley line-art, a toran / marigold garland motif along the top of the hero, delicate gold-line dividers between sections, small diya and kalash icons.
- Type: an elegant serif (like Fraunces or Cormorant) for names and headings, a clean sans (Inter) for details. Couple names large and graceful.
- Gentle feel: soft shadows, rounded photo corners, subtle paper texture.

Sections, top to bottom:
1. Hero: full-width photo of the couple (pre-wedding shoot), soft ivory overlay at the bottom with a small "॥ श्री गणेशाय नमः ॥" line, then "Princi & Akshay" very large, "are getting married", "Sunday, 14 February 2027 · Dehradun", and a countdown "48 Days · 6 Hours · 20 Minutes" in small ornate boxes. A marigold garland across the top edge.
2. Welcome: "With the blessings of our families" heading, a warm two-line invitation: "We joyfully invite you to celebrate the beginning of our forever. Your presence will make our day complete." Signed "— Sharma & Saini families", with a small floral divider.
3. Our story: a soft photo collage of 3–5 couple photos (one tall, two square, rounded corners, slight overlap) with a short line under each, e.g. "Where it all began · 2021", "The proposal · Mussoorie", "Roka ceremony".
4. The celebrations: a vertical timeline of event cards, each with its own small illustration and colour accent: Haldi (yellow-marigold accent, 12 Feb, 10:00 am, Courtyard Lawn, dress code "Shades of yellow"), Mehendi (green accent, 12 Feb, 4:00 pm), Sangeet (rose accent, 13 Feb, 7:00 pm, Heritage Resort), Wedding Ceremony & Pheras (maroon accent, 14 Feb, 7:30 pm, Heritage Resort Dehradun, "Traditional Indian"). Each card: day and date, time, venue, dress code, and an "Open in Maps" link.
5. Watch live: heading "Can't be with us? Watch live", a 16:9 YouTube player in an ornate frame with a "Live now" badge; also the variant "The live stream begins on 14 Feb at 7:30 pm".
6. Photo memories: a beautiful masonry grid of 6–9 photos (couple shoot and family), tap to open a full-screen photo viewer with swipe.
7. Closing: "We can't wait to celebrate with you" over a soft photo, the couple's names in script, and a small footer "Made with Make My Marriage".

Show the full page on mobile and desktop, plus the full-screen photo viewer.
```

## Part 2: Two more themes (same content)

```
Using exactly the same content and sections as the "Wedding site" screens, design two alternative themes for the same wedding website, mobile and desktop:
A. "Royal Rajasthani": deep maroon and ivory, arch (jharokha) shaped photo frames, intricate border patterns, regal and grand.
B. "Garden Pastel": blush pink, sage green and cream, floral watercolour corners, soft and romantic, lighter and more modern but still Indian.
Keep the large couple photos the hero of every theme.
```

## Part 3: Website settings inside the app

```
Design the "Wedding website" page inside the "Make My Marriage" app. Use exactly the same app shell, colours and fonts as the existing "Vendors" and "Expenses" screens (sidebar with "Website" under Share active, background #FBF7F5, white cards, mauve #7D5A68, Fraunces + Inter).

Desktop: two columns.
Left (settings):
1. Header "Wedding website", secondary line "A beautiful page to share with everyone you love." Status pill "Draft — only you can see it" or "Published".
2. "Your link" card: the address, Copy, Open, "Share on WhatsApp", and a QR code with "Download QR".
3. "Theme": three picture cards with previews: "Traditional" (selected), "Royal Rajasthani", "Garden Pastel".
4. "Cover photo": a wide photo with "Change photo".
5. "Our photos": a grid of up to 12 uploaded photos with "+ Add photos" (drag and drop), drag to reorder, a small caption field under each photo, and delete. Helper "These appear in 'Our story' and 'Photo memories'. Your private gallery is never shown."
6. "Welcome message" textarea (counter "0 / 500") and "Signed by" field ("Sharma & Saini families").
7. "Live stream": YouTube link field with helper "Works with YouTube Live and video links", a preview, and a switch "Show on the website". Error "That doesn't look like a YouTube link."
8. "Sections": switches for Our story, Celebrations, Watch live, Photo memories.
9. Sticky bottom bar: "Preview", "Save changes", primary "Publish website" ("Unpublish" when live).
Right: live preview in a phone frame that updates as you change things.

Also: the empty state before any photos ("Add your favourite photos to make your website shine"), uploading progress on photo tiles, the publish confirmation dialog ("Publish your website? Anyone with the link will be able to see it."), and a toast "Your website is live".
Mobile: one column, "Preview" opens full screen, publish as a sticky bottom bar.
```

## Part 4: Not available page

```
A calm page for an unpublished or wrong link, in the Traditional theme: small floral ornament, "This wedding website isn't available yet", "Please check the link with the couple who shared it." Mobile and desktop.
```
