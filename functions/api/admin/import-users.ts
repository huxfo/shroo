import { normaliseEmail } from '../../_lib/auth';
import type { D1Database, Handler } from '../../_lib/cf';
import { escapeHtml, sameOrigin } from '../../_lib/http';
import { ensureSchema } from '../../_lib/store';
import { authorised } from './export';

/**
 * /api/admin/import-users — a one-off for the move from Clerk to Shroo's own
 * sign-in. Paste Clerk's user export (Clerk dashboard → Users → Export, a CSV)
 * and each profile is kept under the same id Clerk gave it, so the wardrobes
 * already saved against that id carry straight over the first time that person
 * signs in with Shroo's own code. Safe to run more than once.
 * Same password box as the rest of /api/admin.
 */

/** Splits one CSV line, honouring quotes. */
function csvRow(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** The (Clerk id, email) pairs in a Clerk users export. */
export function parseClerkExport(csv: string): { id: string; email: string }[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const head = csvRow(lines[0]).map((h) => h.toLowerCase());
  const idCol = head.findIndex((h) => h === 'id' || h === 'user_id');
  const emailCol = head.findIndex((h) => h === 'primary_email_address' || h === 'email_address' || h === 'email');
  if (idCol < 0 || emailCol < 0) return [];
  const users: { id: string; email: string }[] = [];
  for (const line of lines.slice(1)) {
    const row = csvRow(line);
    const id = row[idCol];
    const email = normaliseEmail(row[emailCol]);
    if (id && /^user_[A-Za-z0-9]+$/.test(id) && email) users.push({ id, email });
  }
  return users;
}

export async function importUsers(db: D1Database, users: { id: string; email: string }[], now = Date.now()): Promise<number> {
  let added = 0;
  for (const u of users) {
    const r = await db
      .prepare(`INSERT INTO users (id, email, created_at, source) VALUES (?, ?, ?, 'clerk') ON CONFLICT DO NOTHING`)
      .bind(u.id, u.email, now)
      .run();
    if (r.meta.changes) {
      added++;
      continue;
    }
    // Already signed in with the new code before this ran, under a new id:
    // hand them the wardrobes Clerk's id was keeping, unless they've saved new ones since.
    const existing = await db.prepare('SELECT id FROM users WHERE email = ?').bind(u.email).first<{ id: string }>();
    if (existing && existing.id !== u.id) {
      await db
        .prepare('INSERT INTO account_data (user_id, store, rev, updated_at, data) SELECT ?, store, rev, updated_at, data FROM account_data WHERE user_id = ? ON CONFLICT DO NOTHING')
        .bind(existing.id, u.id)
        .run();
    }
  }
  return added;
}

const page = (body: string) =>
  new Response(
    `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>move clerk profiles</title>
<style>body{font-family:Helvetica,Arial,sans-serif;background:#F4F1EC;color:#1E1B18;max-width:640px;margin:40px auto;padding:0 20px}textarea{width:100%;height:240px;font:13px monospace}button{background:#C8242B;color:#fff;border:0;border-radius:999px;padding:12px 22px;font-weight:bold;font-size:15px;margin-top:12px}a{color:#C8242B}</style></head>
<body><h1>move clerk profiles</h1>${body}<p><a href="/api/admin">back to admin</a></p></body></html>`,
    {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'no-store',
        'x-robots-tag': 'noindex',
        'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
      },
    },
  );

const FORM = `<p>In Clerk: <b>Users</b> → <b>Export</b> (top right), download the CSV, open it in TextEdit, copy everything and paste it here.</p>
<form method="post"><textarea name="csv" required></textarea><br><button type="submit">move them across</button></form>`;

const needPassword = () =>
  new Response('password needed', { status: 401, headers: { 'www-authenticate': 'Basic realm="shroo admin", charset="UTF-8"', 'cache-control': 'no-store' } });

export const onRequestGet: Handler = async ({ request, env }) => {
  if (!authorised(request.headers.get('authorization'), env.ADMIN_TOKEN)) return needPassword();
  return page(FORM);
};

export const onRequestPost: Handler = async ({ request, env }) => {
  if (!authorised(request.headers.get('authorization'), env.ADMIN_TOKEN)) return needPassword();
  if (!sameOrigin(request)) return new Response('forbidden', { status: 403 });
  if (!env.SIGNUPS_DB) return new Response('no database bound', { status: 503 });
  // A plain HTML form posts `csv=<url-encoded text>`.
  const csv = new URLSearchParams(await request.text()).get('csv') ?? '';
  const users = parseClerkExport(csv);
  if (!users.length) return page(`<p><b>No profiles found in that.</b> It needs the columns <code>id</code> and <code>primary_email_address</code>.</p>${FORM}`);
  await ensureSchema(env.SIGNUPS_DB);
  const added = await importUsers(env.SIGNUPS_DB, users);
  return page(`<p><b>Done.</b> Found ${users.length} profile${users.length === 1 ? '' : 's'}, moved ${added} new (${escapeHtml(String(users.length - added))} were already here). They sign in with their usual email and their wardrobes are waiting.</p>`);
};
