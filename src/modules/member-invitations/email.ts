import { formatWeddingDate } from "@/lib/dates";
import type { Role } from "@/modules/memberships/roles";

/**
 * The member invitation email (DECISIONS #27): plain, single column and
 * table-based so it renders in Gmail and Outlook, with a text version.
 * Every user-supplied value is HTML-escaped.
 */

const ROLE_LINES: Record<Role, string> = {
  MANAGER: "You'll join as a Manager: you can plan events, guests, tasks and expenses.",
  ADMIN: "You'll join as an Admin: you can plan everything and invite or manage members.",
};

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

export function memberInvitationEmail(input: {
  inviterName: string;
  weddingTitle: string;
  weddingDate: string;
  role: Role;
  link: string;
  expiresInDays: number;
}): { subject: string; html: string; text: string } {
  const inviter = oneLine(input.inviterName);
  const title = oneLine(input.weddingTitle);
  const date = formatWeddingDate(input.weddingDate);
  const intro = `${inviter} has invited you to help plan ${title}'s wedding on ${date}.`;
  const expiry = `This link expires in ${input.expiresInDays} days.`;
  const ignore = "If you weren't expecting this email, you can safely ignore it.";

  const subject = `${inviter} invited you to plan ${title}'s wedding`;

  const text = [
    "You're invited to plan a wedding",
    "",
    intro,
    ROLE_LINES[input.role],
    "",
    `Accept the invitation: ${input.link}`,
    "",
    expiry,
    "",
    ignore,
  ].join("\n");

  const e = escapeHtml;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${e(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#fbf7f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fbf7f5;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e8deda;border-radius:12px;">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:600;color:#2b2224;">Make My Marriage</td></tr>
<tr><td style="padding:16px 32px 0;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:34px;font-weight:600;color:#2b2224;">You're invited to plan a wedding</td></tr>
<tr><td style="padding:16px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#2b2224;">${e(intro)}</td></tr>
<tr><td style="padding:12px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:22px;color:#6b5e61;">${e(ROLE_LINES[input.role])}</td></tr>
<tr><td style="padding:28px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="border-radius:8px;background:#7d5a68;">
<a href="${e(input.link)}" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:8px;">Accept invitation</a>
</td></tr></table>
</td></tr>
<tr><td style="padding:20px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:20px;color:#6b5e61;">${e(expiry)}</td></tr>
<tr><td style="padding:12px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#6b5e61;word-break:break-all;">Button not working? Copy this link: <a href="${e(input.link)}" style="color:#7d5a68;">${e(input.link)}</a></td></tr>
<tr><td style="padding:24px 32px 32px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#6b5e61;border-top:1px solid #e8deda;margin-top:24px;">${e(ignore)}</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, html, text };
}
