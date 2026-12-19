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

/** The sign-in code email: plain and clean, like a big brand's account email. */
export function signInCodeEmail(code: string, isFirstTime: boolean): Omit<Email, 'to'> {
  const safe = escapeHtml(code);
  const heading = isFirstTime ? 'Confirm your email' : 'Your sign-in code';
  const line = isFirstTime ? 'Enter this code on shroo to finish making your profile.' : 'Enter this code on shroo to sign in.';
  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${heading}</title></head>
<body style="margin:0;padding:0;background:#F4F1EC;">
<div style="display:none;max-height:0;overflow:hidden;">Your shroo code is ${safe}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F1EC;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:480px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1E1B18;">
  <tr><td style="padding:0 4px 20px 4px;">
    <a href="https://shroo.uk/"><img src="https://shroo.uk/emails/logo-red.png" width="96" alt="shroo" style="display:block;width:96px;height:auto;border:0;"></a>
  </td></tr>
  <tr><td style="background:#FFFFFF;border-radius:12px;padding:36px 32px;">
    <p style="margin:0;font-size:22px;line-height:28px;font-weight:600;color:#1E1B18;">${heading}</p>
    <p style="margin:12px 0 0 0;font-size:15px;line-height:22px;color:#4A4540;">${line}</p>
    <p style="margin:24px 0 0 0;font-size:34px;line-height:40px;font-weight:700;letter-spacing:8px;color:#1E1B18;font-family:'SF Mono',Menlo,Consolas,monospace;">${safe}</p>
    <p style="margin:24px 0 0 0;font-size:13px;line-height:20px;color:#7E7870;">This code expires in 10 minutes. If you didn’t request it, you can ignore this email.</p>
  </td></tr>
  <tr><td style="padding:20px 4px 0 4px;font-size:12px;line-height:18px;color:#8A847C;">
    Shroo · Manchester, UK · <a href="https://shroo.uk/" style="color:#8A847C;">shroo.uk</a> · <a href="https://shroo.uk/privacy" style="color:#8A847C;">Privacy</a>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const text = `${heading}\n\n${line}\n\n${code}\n\nThis code expires in 10 minutes. If you didn’t request it, you can ignore this email.\n\nShroo · Manchester, UK · shroo.uk`;
  return { subject: `Your shroo code: ${code}`, html, text };
}
