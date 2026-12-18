import type { Env } from './cf';
import { escapeHtml } from './http';

/**
 * Emails to shoppers (today: sign-in codes). Shroo writes and designs every
 * email itself, here; the delivery service is only the pipe that gets it to
 * the inbox. To change the look, edit `signInCodeEmail` below. To change the
 * pipe, change `sendEmail` only.
 *
 * Pipe: Resend (https://resend.com/docs/api-reference/emails/send-email),
 * free for 3,000 emails a month / 100 a day. Needs `RESEND_API_KEY` set as a
 * secret in Pages, and shroo.uk verified in Resend (a few DNS records).
 */

export type Email = { to: string; subject: string; html: string; text: string };

/** Who the emails come from. Replies land in contact@shroo.uk like any other mail. */
export const DEFAULT_FROM = 'shroo <contact@shroo.uk>';

export async function sendEmail(env: Env, email: Email, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  try {
    const res = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.EMAIL_FROM || DEFAULT_FROM, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
    });
    if (!res.ok) console.log('email send failed', res.status, (await res.text()).slice(0, 300));
    return res.ok;
  } catch (e) {
    console.log('email send failed', String(e));
    return false;
  }
}

/** The sign-in code email, in the same look as the welcome email (public/emails/welcome.html). */
export function signInCodeEmail(code: string, isFirstTime: boolean): Omit<Email, 'to'> {
  const spaced = escapeHtml(`${code.slice(0, 3)} ${code.slice(3)}`);
  const line = isFirstTime ? 'Type this code on shroo to make your profile.' : 'Type this code on shroo to sign in.';
  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Your shroo code</title></head>
<body style="margin:0;padding:0;background:#F4F1EC;">
<div style="display:none;max-height:0;overflow:hidden;">${spaced} is your shroo code</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F1EC;">
<tr><td align="center">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:#F4F1EC;font-family:Helvetica,Arial,sans-serif;color:#1E1B18;">
  <tr><td align="center" style="padding:44px 24px 0 24px;">
    <a href="https://shroo.uk/"><img src="https://shroo.uk/emails/logo-red.png" width="220" alt="SHROO" style="display:block;width:220px;height:auto;border:0;"></a>
  </td></tr>
  <tr><td align="center" style="padding:30px 40px 0 40px;font-size:17px;line-height:25px;text-align:center;color:#1E1B18;">${line}</td></tr>
  <tr><td align="center" style="padding:20px 24px 0 24px;">
    <div style="display:inline-block;background:#FFFFFF;border:2px solid #C8242B;border-radius:16px;padding:18px 30px;font-size:40px;line-height:44px;font-weight:bold;letter-spacing:6px;color:#C8242B;font-family:Helvetica,Arial,sans-serif;">${spaced}</div>
  </td></tr>
  <tr><td align="center" style="padding:20px 60px 40px 60px;font-size:14px;line-height:21px;text-align:center;color:#6B645D;">
    It works for 10 minutes. If you didn’t ask for it, ignore this email and nothing happens.
  </td></tr>
  <tr><td align="center" style="background:#1A1A1A;padding:30px 24px 26px 24px;text-align:center;">
    <a href="https://shroo.uk/"><img src="https://shroo.uk/emails/logo-footer.png" width="190" alt="SHROO" style="display:block;width:190px;height:auto;border:0;margin:0 auto;"></a>
    <p style="margin:12px 0 0 0;font-size:15px;font-weight:bold;"><a href="https://shroo.uk/" style="color:#FFFFFF;text-decoration:none;">shroo.uk</a></p>
    <p style="margin:8px 0 0 0;font-size:13px;color:#A8A29A;">Shop every retailer in one place.</p>
    <p style="margin:16px 0 0 0;font-size:11px;line-height:16px;color:#7E7870;">You got this because someone typed this address into shroo’s sign-in. <a href="https://shroo.uk/privacy" style="color:#7E7870;">Privacy</a></p>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const text = `${line}\n\n${code}\n\nIt works for 10 minutes. If you didn’t ask for it, ignore this email and nothing happens.\n\nshroo.uk`;
  return { subject: `${code} is your shroo code`, html, text };
}
