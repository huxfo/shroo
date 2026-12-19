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

export type Email = {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Overrides the sender for this one email, e.g. `Sam from shroo <contact@shroo.uk>`. */
  from?: string;
  /** Where replies go, if not the sender. */
  replyTo?: string;
};

/** Who the emails come from. Replies land in contact@shroo.uk like any other mail. */
export const DEFAULT_FROM = 'shroo <contact@shroo.uk>';

export async function sendEmail(env: Env, email: Email, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!env.RESEND_API_KEY) return false;
  try {
    const res = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: email.from || env.EMAIL_FROM || DEFAULT_FROM,
        to: [email.to],
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(email.replyTo ? { reply_to: email.replyTo } : {}),
      }),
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

/**
 * The shop emails come from Sam by name, from sam@shroo.uk, and replies go
 * there too. sam@shroo.uk needs a Cloudflare Email Routing rule to Sam's inbox.
 */
export const SHOP_EMAIL_FROM = 'Sam from shroo <sam@shroo.uk>';

/**
 * The "you're listed" email to a shop already on Shroo: same look as the
 * sign-in email (small logo, one white card), Sam's words, and one button to
 * the shop's own page on Shroo.
 */
export function shopListedEmail(shop: { id: string; name: string }): Omit<Email, 'to'> {
  const name = escapeHtml(shop.name);
  const page = `https://shroo.uk/shops/${encodeURIComponent(shop.id)}`;
  const subject = `${shop.name} is on Shroo. Happy to keep you, or take you off`;
  const p = (html: string, top = 16) => `<p style="margin:${top}px 0 0 0;font-size:15px;line-height:23px;color:#1E1B18;">${html}</p>`;
  const html = `<!DOCTYPE html>
<html lang="en-GB">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#F4F1EC;">
<div style="display:none;max-height:0;overflow:hidden;">${name} is already on Shroo. Happy to stay, or would you rather come off?</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#F4F1EC;">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:560px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#1E1B18;">
  <tr><td style="padding:0 4px 20px 4px;">
    <a href="https://shroo.uk/"><img src="https://shroo.uk/emails/logo-red.png" width="96" alt="shroo" style="display:block;width:96px;height:auto;border:0;"></a>
  </td></tr>
  <tr><td style="background:#FFFFFF;border-radius:12px;padding:36px 32px;">
    ${p(`Hi ${name} team,`, 0)}
    ${p(`I’m Sam, and I’ve built Shroo (<a href="https://shroo.uk/" style="color:#C8242B;">shroo.uk</a>), a site that puts independent UK clothing shops in one place, starting with Manchester. Shoppers search across all the shops at once, and every purchase happens on your own website or your own Shopify checkout. You’re the seller, so you keep the customer, the money and the delivery. Shroo never takes payment and charges you nothing.`)}
    ${p(`${name} is already on Shroo. I listed your pieces from your public shop feed, with your photos and prices, so I want to be upfront and ask you properly:`)}
    ${p(`<b>Happy to stay?</b> Your page is below. If you’d like, send me two lines about the shop and a photo, and I’ll put them on your page instead of the short description I wrote.`)}
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0 4px 0;"><tr><td style="background:#C8242B;border-radius:999px;">
      <a href="${page}" style="display:inline-block;padding:12px 24px;font-size:15px;font-weight:600;color:#FFFFFF;text-decoration:none;">See ${name} on shroo</a>
    </td></tr></table>
    ${p(`<b>Rather not?</b> Just reply “take us off” and you’ll be gone within a day, no questions asked.`)}
    ${p(`Prices and stock are checked live with your shop each time someone opens a piece, so Shroo never shows a price you don’t charge. Orders from Shroo show “shroo” as their source in your Shopify, so you can see what it sends you. If you run an affiliate programme I’m happy to join it, but it’s not a condition of being listed.`)}
    ${p(`<b>Rather talk it through?</b> I’d be glad to have a quick Google Meet call. Just reply with a time that suits you and I’ll send you a link.`)}
    ${p('Thanks for what you do.')}
    ${p('Sam<br><span style="color:#7E7870;">Shroo · <a href="https://shroo.uk/" style="color:#7E7870;">shroo.uk</a> · <a href="mailto:sam@shroo.uk" style="color:#7E7870;">sam@shroo.uk</a></span>')}
  </td></tr>
  <tr><td style="padding:20px 4px 0 4px;font-size:12px;line-height:18px;color:#8A847C;">
    Shroo · Manchester, UK · <a href="https://shroo.uk/" style="color:#8A847C;">shroo.uk</a> · <a href="https://shroo.uk/privacy" style="color:#8A847C;">Privacy</a>
  </td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
  const text = `Hi ${shop.name} team,

I'm Sam, and I've built Shroo (shroo.uk), a site that puts independent UK clothing shops in one place, starting with Manchester. Shoppers search across all the shops at once, and every purchase happens on your own website or your own Shopify checkout. You're the seller, so you keep the customer, the money and the delivery. Shroo never takes payment and charges you nothing.

${shop.name} is already on Shroo. I listed your pieces from your public shop feed, with your photos and prices, so I want to be upfront and ask you properly:

- Happy to stay? Your page is here: ${page}. If you'd like, send me two lines about the shop and a photo, and I'll put them on your page instead of the short description I wrote.
- Rather not? Just reply "take us off" and you'll be gone within a day, no questions asked.

Prices and stock are checked live with your shop each time someone opens a piece, so Shroo never shows a price you don't charge. Orders from Shroo show "shroo" as their source in your Shopify, so you can see what it sends you. If you run an affiliate programme I'm happy to join it, but it's not a condition of being listed.

Rather talk it through? I'd be glad to have a quick Google Meet call. Just reply with a time that suits you and I'll send you a link.

Thanks for what you do.

Sam
Shroo · shroo.uk · sam@shroo.uk`;
  return { subject, html, text, from: SHOP_EMAIL_FROM, replyTo: 'sam@shroo.uk' };
}
