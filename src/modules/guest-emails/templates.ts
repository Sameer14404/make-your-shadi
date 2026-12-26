import { formatWeddingDate } from "@/lib/dates";

/**
 * Guest invitation and RSVP reminder emails (PRD 9.12–9.13, Stitch
 * "Email — Guest Invitation / RSVP Reminder"). Single column and
 * table-based so they render in Gmail and Outlook, with a text version.
 * Every value from the couple or a guest is HTML-escaped.
 */

export type GuestEmailEvent = { name: string; startsAt: Date };

export type GuestEmailInput = {
  guestName: string;
  brideName: string;
  groomName: string;
  /** YYYY-MM-DD */
  weddingDate: string;
  city: string | null;
  timeZone: string;
  events: GuestEmailEvent[];
  link: string;
  /** Invitations only: the couple's optional personal note. */
  note?: string | null;
  /** Reminders only: the wedding's "reply by" date, YYYY-MM-DD, when set. */
  rsvpBy?: string | null;
};

export type RenderedEmail = { subject: string; html: string; text: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Names go into the subject line, so drop line breaks. */
const oneLine = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

/** "Saturday, 14 February 2027" */
function longDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(y!, m! - 1, d)),
  );
  return `${weekday}, ${formatWeddingDate(date)}`;
}

/** "14 Feb 2027" */
function shortDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y!, m! - 1, d)));
}

/** "Fri 12 Feb, 10:00 AM" in the wedding's time zone. */
export function eventWhen(startsAt: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  }).formatToParts(startsAt);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("weekday")} ${part("day")} ${part("month")}, ${part("hour")}:${part("minute")} ${part("dayPeriod").toUpperCase()}`;
}

function firstName(name: string): string {
  return oneLine(name).split(/\s+/)[0] || oneLine(name);
}

function render(
  input: GuestEmailInput,
  copy: {
    kicker: string;
    subject: string;
    message: string;
    eventsHeading: string;
    button: string;
    note: string | null;
  },
): RenderedEmail {
  const couple = `${oneLine(input.groomName)} & ${oneLine(input.brideName)}`;
  const when = [longDate(input.weddingDate), input.city ? oneLine(input.city) : null]
    .filter(Boolean)
    .join(" · ");
  const greeting = `Dear ${firstName(input.guestName)},`;
  const events = input.events.map((event) => ({
    name: oneLine(event.name),
    when: eventWhen(event.startsAt, input.timeZone),
  }));
  const footer = `Sent with love by ${couple} via Make My Marriage.`;

  const text = [
    copy.kicker,
    couple,
    when,
    "",
    greeting,
    copy.message,
    ...(copy.note ? ["", `A note from ${couple}:`, `"${copy.note}"`] : []),
    ...(events.length
      ? ["", `${copy.eventsHeading}:`, ...events.map((e) => `- ${e.name} · ${e.when}`)]
      : []),
    "",
    `${copy.button}: ${input.link}`,
    "",
    footer,
  ].join("\n");

  const e = escapeHtml;
  const sans = "font-family:Arial,Helvetica,sans-serif;";
  const serif = "font-family:Georgia,'Times New Roman',serif;";
  const noteBlock = copy.note
    ? `<tr><td style="padding:20px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4ebee;border-radius:10px;">
<tr><td style="padding:16px 20px;">
<div style="${sans}font-size:12px;letter-spacing:0.04em;text-transform:uppercase;color:#7d5a68;">A note from ${e(couple)}</div>
<div style="${serif}font-size:16px;line-height:24px;font-style:italic;color:#2b2224;padding-top:6px;">&ldquo;${e(copy.note)}&rdquo;</div>
</td></tr></table>
</td></tr>`
    : "";
  const eventRows = events
    .map(
      (event) =>
        `<tr><td style="padding:10px 0;border-top:1px solid #e8deda;${sans}font-size:15px;font-weight:600;color:#2b2224;">${e(event.name)}</td><td align="right" style="padding:10px 0;border-top:1px solid #e8deda;${sans}font-size:14px;color:#6b5e61;">${e(event.when)}</td></tr>`,
    )
    .join("");
  const eventsBlock = events.length
    ? `<tr><td style="padding:24px 32px 0;">
<div style="${sans}font-size:12px;letter-spacing:0.04em;text-transform:uppercase;color:#6b5e61;padding-bottom:6px;">${e(copy.eventsHeading)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${eventRows}</table>
</td></tr>`
    : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(copy.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#fbf7f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf7f5;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e8deda;border-radius:12px;">
<tr><td align="center" style="padding:36px 32px 0;${sans}font-size:13px;letter-spacing:0.08em;text-transform:uppercase;color:#7d5a68;">${e(copy.kicker)}</td></tr>
<tr><td align="center" style="padding:10px 32px 0;${serif}font-size:34px;line-height:42px;font-weight:600;color:#2b2224;">${e(couple)}</td></tr>
<tr><td align="center" style="padding:8px 32px 0;${sans}font-size:15px;color:#6b5e61;">${e(when)}</td></tr>
<tr><td align="center" style="padding:20px 32px 0;color:#c9b3bb;font-size:14px;letter-spacing:6px;">&#10086; &#10086; &#10086;</td></tr>
<tr><td style="padding:20px 32px 0;${sans}font-size:16px;line-height:24px;color:#2b2224;">${e(greeting)}</td></tr>
<tr><td style="padding:8px 32px 0;${sans}font-size:16px;line-height:24px;color:#2b2224;">${e(copy.message)}</td></tr>
${noteBlock}
${eventsBlock}
<tr><td align="center" style="padding:28px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:8px;background:#7d5a68;">
<a href="${e(input.link)}" style="display:inline-block;padding:14px 32px;${sans}font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">${e(copy.button)}</a>
</td></tr></table>
</td></tr>
<tr><td align="center" style="padding:16px 32px 0;${sans}font-size:13px;line-height:20px;color:#6b5e61;word-break:break-all;">Or open your personal link: <a href="${e(input.link)}" style="color:#7d5a68;">${e(input.link)}</a></td></tr>
<tr><td align="center" style="padding:28px 32px 32px;${sans}font-size:12px;line-height:18px;color:#6b5e61;">${e(footer)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject: copy.subject, html, text };
}

export function guestInvitationEmail(input: GuestEmailInput): RenderedEmail {
  const couple = `${oneLine(input.groomName)} & ${oneLine(input.brideName)}`;
  const note = input.note ? oneLine(input.note) : null;
  return render(input, {
    kicker: "You're invited",
    subject: `You're invited: ${couple} · ${shortDate(input.weddingDate)}`,
    message:
      "We would be honoured to have you with us as we celebrate our wedding. Please let us know if you can join.",
    eventsHeading: "You're invited to",
    button: "View invitation & RSVP",
    note,
  });
}

export function rsvpReminderEmail(input: GuestEmailInput): RenderedEmail {
  const couple = `${oneLine(input.groomName)} & ${oneLine(input.brideName)}`;
  const by = input.rsvpBy ? ` by ${formatWeddingDate(input.rsvpBy)}` : "";
  return render(input, {
    kicker: "A gentle reminder",
    subject: `Reminder: please reply for ${couple}'s wedding`,
    message: `We haven't heard from you yet. Please let us know${by} if you can join us.`,
    eventsHeading: "Your invited events",
    button: "Reply to the invitation",
    note: null,
  });
}
