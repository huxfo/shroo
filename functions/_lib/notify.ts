import type { Env } from './cf';

/**
 * Emails contact@shroo.uk about a new sign-up, through the `shroo-notify`
 * Worker (workers/notify). Pages Functions can't send email themselves —
 * Cloudflare only offers the send-email binding to Workers — so this hands
 * the message to that Worker over a service binding.
 *
 * Best effort by design: the sign-up is already saved in D1 before this
 * runs, so a missing binding or a failed send never loses anyone's details
 * and never shows the visitor an error.
 */
export async function notify(env: Env, message: { subject: string; text: string; replyTo?: string }): Promise<void> {
  if (!env.NOTIFY) return;
  try {
    const res = await env.NOTIFY.fetch('https://notify.internal/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(message),
    });
    if (!res.ok) console.warn('notify failed', res.status, await res.text());
  } catch (e) {
    console.warn('notify failed', e);
  }
}

/** "label: value" lines, skipping empty values. */
export function lines(pairs: [string, string | undefined | null][]): string {
  return pairs
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
}
