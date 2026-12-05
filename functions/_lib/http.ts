/** Small response helpers shared by the sign-up functions. */

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

/** A failure the form can show as-is, optionally pinned to one field. */
export function fail(status: number, error: string, field?: string): Response {
  return json({ ok: false, error, ...(field ? { field } : {}) }, status);
}

/**
 * Only the site's own pages may post here. Browsers always send `Origin` on a
 * cross-site POST, so a mismatch means another site is trying to submit on a
 * visitor's behalf. A missing Origin (curl, some privacy tools) is allowed:
 * the honeypot and rate limit still apply.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** Reads a JSON object body of at most `maxBytes`, or null if it's anything else. */
export async function readJsonObject(request: Request, maxBytes = 8_000): Promise<Record<string, unknown> | null> {
  const type = request.headers.get('content-type') ?? '';
  if (!type.includes('application/json')) return null;
  const text = await request.text();
  if (text.length > maxBytes) return null;
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);
}
