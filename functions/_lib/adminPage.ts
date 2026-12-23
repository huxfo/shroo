/**
 * The one page Sam opens at /api/admin: everything shroo has collected, at a
 * glance. Stats headline and funnel, every shopper email sign-up, every shop
 * application, every pop-up answer and comment, and links to the full stats,
 * the CSV downloads and the outside dashboards.
 *
 * Holds personal data (email addresses), so it is only ever served behind the
 * ADMIN_TOKEN password box, with no-store and noindex.
 */
import type { D1Database } from './cf';
import { escapeHtml } from './http';
import { loadStats, RANGES, type StatsData } from './statsPage';

export type SubscriberRow = { id: number; created_at: string; email: string; first_name: string | null; city: string | null; source: string | null };
export type ShopApplicationRow = {
  id: number;
  created_at: string;
  status: string;
  shop_name: string;
  website: string;
  contact_name: string;
  email: string;
  city: string;
  sells: string;
  instagram: string | null;
  on_shopify: string | null;
  price_range: string | null;
  sizes: string | null;
  physical_shop: string | null;
  notes: string | null;
};
export type AnswerRow = { id: number; created_at: string; question_id: string; question: string; answer: string; page: string | null };

export type AdminData = {
  stats: StatsData;
  subscribers: SubscriberRow[];
  shops: ShopApplicationRow[];
  answers: AnswerRow[];
  /** Shopper profiles (Shroo's own sign-in, `users`). */
  accounts: number;
};

export async function loadAdmin(db: D1Database, days: number | null, now = new Date()): Promise<AdminData> {
  const [stats, subscribers, shops, answers, accounts] = await Promise.all([
    loadStats(db, days, 'day', now),
    db.prepare('SELECT id, created_at, email, first_name, city, source FROM subscribers ORDER BY id DESC').all<SubscriberRow>(),
    db
      .prepare(
        'SELECT id, created_at, status, shop_name, website, contact_name, email, city, sells, instagram, on_shopify, price_range, sizes, physical_shop, notes FROM shop_applications ORDER BY id DESC',
      )
      .all<ShopApplicationRow>(),
    db.prepare('SELECT id, created_at, question_id, question, answer, page FROM survey_answers ORDER BY id DESC').all<AnswerRow>(),
    db.prepare('SELECT COUNT(*) AS n FROM users').first<{ n: number }>(),
  ]);
  return { stats, subscribers: subscribers.results, shops: shops.results, answers: answers.results, accounts: Number(accounts?.n ?? 0) };
}

/** Outside dashboards and shroo's own pages, all in one row. Sign-ins happen on each site, never here. */
export const ADMIN_LINKS: { group: string; links: [label: string, href: string][] }[] = [
  {
    group: 'shroo',
    links: [
      ['full stats', '/api/admin/stats'],
      ['stats by week', '/api/admin/stats?by=week&days=90'],
      ['shroo.uk', 'https://shroo.uk/'],
      ['welcome email', '/emails/welcome.html'],
      ['list your shop page', '/list-your-shop'],
      ['email sign-up page', '/join'],
    ],
  },
  {
    group: 'downloads (CSV)',
    links: [
      ['email sign-ups', '/api/admin/export?list=subscribers'],
      ['shop applications', '/api/admin/export?list=shops'],
      ['answers and comments', '/api/admin/export?list=answers'],
      ['stats, by day', '/api/admin/stats?days=all&format=csv'],
      ['searches, by day', '/api/admin/stats?days=all&format=csv&list=searches'],
    ],
  },
  {
    group: 'money (sales show here, not on shroo)',
    links: [
      ['Sovrn Commerce', 'https://www.sovrn.com/'],
      ['Awin', 'https://ui.awin.com/'],
      ['Rakuten Advertising', 'https://rakutenadvertising.com/'],
    ],
  },
  {
    group: 'running the site',
    links: [
      ['Cloudflare', 'https://dash.cloudflare.com/'],
      ['Resend (sign-in emails)', 'https://resend.com/emails'],
      ['Email the shops (you’re listed)', '/api/admin/shop-emails'],
      ['Move old Clerk profiles', '/api/admin/import-users'],
      ['GitHub code', 'https://github.com/huxfo/shroo'],
    ],
  },
];

const num = (n: number) => n.toLocaleString('en-GB');
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '–');
const cell = (v: unknown) => escapeHtml(v === null || v === undefined ? '' : String(v));
/** "2026-12-16T22:40:11Z" → "16 Dec 2026, 22:40" (UTC, as stored). */
export function when(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCDate()} ${d.toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' })} ${d.getUTCFullYear()}, ${d.toISOString().slice(11, 16)}`;
}
/** Only http(s) links are clickable; anything else shows as plain text. */
function safeLink(url: string | null, label = url): string {
  if (!url) return '';
  const href = /^https?:\/\//i.test(url) ? url : /^[\w.-]+\.[a-z]{2,}(\/|$)/i.test(url) ? `https://${url}` : '';
  return href ? `<a class="dl" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${cell(label)}</a>` : cell(label);
}
function sinceCount(rows: { created_at: string }[], days: number, now: Date): number {
  const cutoff = now.getTime() - days * 86_400_000;
  return rows.filter((r) => new Date(r.created_at).getTime() >= cutoff).length;
}

const STYLE = `<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;margin:0;background:#faf7f2;color:#1b1b1b}
  main{max-width:1100px;margin:0 auto;padding:28px 20px 60px}
  h1{font-size:28px;margin:0 0 4px;color:#d7261e;letter-spacing:-.5px}
  h2{font-size:18px;margin:40px 0 10px;scroll-margin-top:60px}
  h2 small{font-weight:400;color:#666;font-size:14px}
  p.sub{margin:0 0 18px;color:#666;font-size:14px}
  .jump{position:sticky;top:0;z-index:2;background:#faf7f2;padding:10px 0;border-bottom:1px solid #eee;display:flex;flex-wrap:wrap;gap:6px}
  .jump a,nav a{padding:6px 12px;border-radius:999px;border:1px solid #ddd;color:#1b1b1b;text-decoration:none;font-size:14px;background:#fff}
  nav{display:flex;flex-wrap:wrap;gap:6px;margin:14px 0}
  nav a.on{background:#1b1b1b;color:#fff;border-color:#1b1b1b}
  .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}
  .tile{background:#fff;border-radius:14px;padding:16px 18px;border:1px solid #eee;text-decoration:none;color:inherit}
  .tile b{display:block;font-size:30px;letter-spacing:-.5px;font-variant-numeric:tabular-nums}
  .tile span{font-size:13px;color:#666}
  .funnel div{display:grid;grid-template-columns:170px 1fr 170px;align-items:center;gap:12px;margin:6px 0;font-size:14px}
  .bar{height:22px;border-radius:6px;background:#d7261e;min-width:2px}
  .funnel em{font-style:normal;color:#666;font-variant-numeric:tabular-nums;text-align:right}
  table{width:100%;border-collapse:collapse;background:#fff;font-size:14px;border:1px solid #eee}
  th,td{padding:8px 10px;text-align:left;border-bottom:1px solid #f0ece6;vertical-align:top}
  td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
  th{background:#f4efe8;font-weight:600;font-size:13px;white-space:nowrap}
  td.when{white-space:nowrap;color:#666}
  .scroll{overflow-x:auto;border-radius:12px}
  .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px}
  .links{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
  .links div{background:#fff;border:1px solid #eee;border-radius:14px;padding:14px 16px}
  .links h3{margin:0 0 8px;font-size:13px;color:#666;font-weight:600}
  .links a{display:block;color:#d7261e;margin:4px 0;font-size:15px}
  textarea{width:100%;box-sizing:border-box;min-height:70px;font:13px/1.4 ui-monospace,Menlo,monospace;border:1px solid #ddd;border-radius:10px;padding:10px;background:#fff}
  .note{font-size:13px;color:#555;line-height:1.5}
  a.dl{color:#d7261e}
  .answer{white-space:pre-wrap;max-width:560px}
  .pill{display:inline-block;padding:2px 8px;border-radius:999px;background:#f4efe8;font-size:12px}
</style>`;

export function renderAdminPage(d: AdminData, now = new Date()): string {
  const s = d.stats;
  const t: Record<string, number> = {};
  for (const r of s.totals) t[r.kind] = (t[r.kind] ?? 0) + Number(r.n || 0);
  const visits = t.visit ?? 0;
  const clicksOut = (t.buy ?? 0) + (t.cart ?? 0) + (t.shop_visit ?? 0);
  const range = s.days ? `last ${s.days} days` : 'all time';
  const rangeLink = (days: number | null, label: string) => `<a class="${s.days === days ? 'on' : ''}" href="?days=${days ?? 'all'}">${label}</a>`;

  const comments = d.answers.filter((a) => a.question_id === 'thoughts' || a.question_id === 'better');
  const newShops = d.shops.filter((x) => x.status === 'new').length;

  const funnel = [
    ['visits', visits],
    ['searched', t.reach_search ?? 0],
    ['viewed a piece', t.reach_view ?? 0],
    ['saved to a wardrobe', t.reach_save ?? 0],
    ['clicked through to a shop', t.reach_buy ?? 0],
  ] as const;
  const top = Math.max(1, visits);

  // Top shops by clicks out, top searches: first 10 of each; the full lists are on the stats page.
  const shopTotals = new Map<string, { views: number; out: number }>();
  for (const r of s.shops) {
    const e = shopTotals.get(r.shop) ?? { views: 0, out: 0 };
    if (r.kind === 'view') e.views += Number(r.n || 0);
    if (r.kind === 'buy' || r.kind === 'cart' || r.kind === 'shop_visit') e.out += Number(r.n || 0);
    shopTotals.set(r.shop, e);
  }
  const topShops = [...shopTotals.entries()].sort((a, b) => b[1].out - a[1].out || b[1].views - a[1].views).slice(0, 10);
  const topSearches = s.searches.slice(0, 10);

  const emails = d.subscribers.map((r) => r.email).join(', ');

  const subscriberRows = d.subscribers
    .map(
      (r) =>
        `<tr><td class="when">${cell(when(r.created_at))}</td><td><a class="dl" href="mailto:${escapeHtml(encodeURIComponent(r.email).replace(/%40/g, '@'))}">${cell(r.email)}</a></td><td>${cell(r.first_name)}</td><td>${cell(r.city)}</td><td>${cell(r.source)}</td></tr>`,
    )
    .join('');

  const shopRows = d.shops
    .map(
      (r) =>
        `<tr><td class="when">${cell(when(r.created_at))}</td><td><b>${cell(r.shop_name)}</b><br>${safeLink(r.website)}</td><td><span class="pill">${cell(r.status)}</span></td><td>${cell(r.contact_name)}<br><a class="dl" href="mailto:${escapeHtml(encodeURIComponent(r.email).replace(/%40/g, '@'))}">${cell(r.email)}</a></td><td>${cell(r.city)}</td><td>${cell(r.sells)}</td><td>${cell(r.instagram)}</td><td>${cell(r.on_shopify)}</td><td>${cell(r.price_range)}</td><td>${cell(r.sizes)}</td><td>${cell(r.physical_shop)}</td><td class="answer">${cell(r.notes)}</td></tr>`,
    )
    .join('');

  const answerRows = d.answers
    .map((r) => `<tr><td class="when">${cell(when(r.created_at))}</td><td>${cell(r.question)}</td><td class="answer">${cell(r.answer)}</td><td>${cell(r.page)}</td></tr>`)
    .join('');

  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>shroo · everything</title>
${STYLE}</head><body><main>
<h1>shroo, everything</h1>
<p class="sub">updated ${cell(when(now.toISOString()))} UTC, every time you open this page · private: keep this link and password to yourself, it shows people’s email addresses</p>
<div class="jump"><a href="#glance">at a glance</a><a href="#emails">email sign-ups</a><a href="#shops">shop applications</a><a href="#answers">answers and comments</a><a href="#stats">stats</a><a href="#links">links</a></div>

<h2 id="glance">at a glance</h2>
<div class="tiles">
  <a class="tile" href="#stats"><b>${num(visits)}</b><span>visits, ${range}</span></a>
  <a class="tile" href="#stats"><b>${pct(t.reach_buy ?? 0, visits)}</b><span>of visits clicked through to a shop, ${range}</span></a>
  <a class="tile" href="#stats"><b>${num(clicksOut)}</b><span>clicks through to shops, ${range}</span></a>
  <a class="tile" href="#emails"><b>${num(d.subscribers.length)}</b><span>email sign-ups, all time · ${num(sinceCount(d.subscribers, 7, now))} in the last 7 days</span></a>
  <a class="tile" href="#shops"><b>${num(d.shops.length)}</b><span>shop applications, all time · ${num(newShops)} marked new</span></a>
  <a class="tile" href="#answers"><b>${num(d.answers.length)}</b><span>pop-up answers, all time · ${num(comments.length)} of them comments</span></a>
  <div class="tile"><b>${num(d.accounts)}</b><span>shopper profiles (people who’ve signed in at least once)</span></div>
</div>
<nav>${RANGES.map((n) => rangeLink(n, `${n} days`)).join('')}${rangeLink(null, 'all time')}</nav>
<p class="note">the range only changes the stats. sign-ups, applications and answers always show everything, newest first. people who unsubscribed are deleted, so they aren’t here.</p>

<h2 id="emails">email sign-ups <small>${num(d.subscribers.length)}</small></h2>
${
  d.subscribers.length
    ? `<p class="note">every address, ready to copy into Gmail’s Bcc:</p><textarea readonly>${cell(emails)}</textarea>
<div class="scroll"><table><tr><th>signed up (UTC)</th><th>email</th><th>first name</th><th>city</th><th>where</th></tr>${subscriberRows}</table></div>`
    : '<p class="note">no sign-ups yet.</p>'
}

<h2 id="shops">shop applications <small>${num(d.shops.length)}</small></h2>
${
  d.shops.length
    ? `<div class="scroll"><table><tr><th>applied (UTC)</th><th>shop</th><th>status</th><th>contact</th><th>town</th><th>sells</th><th>instagram</th><th>on Shopify</th><th>prices</th><th>sizes</th><th>physical shop</th><th>notes</th></tr>${shopRows}</table></div>`
    : '<p class="note">no applications yet.</p>'
}

<h2 id="answers">answers and comments <small>${num(d.answers.length)}</small></h2>
${
  d.answers.length
    ? `<div class="scroll"><table><tr><th>sent (UTC)</th><th>question</th><th>answer</th><th>page</th></tr>${answerRows}</table></div>`
    : '<p class="note">no answers yet.</p>'
}

<h2 id="stats">stats <small>${range} · <a class="dl" href="/api/admin/stats?days=${s.days ?? 'all'}">full stats page</a></small></h2>
<div class="funnel">
${funnel.map(([label, n]) => `<div><span>${label}</span><div class="bar" style="width:${((n / top) * 100).toFixed(1)}%"></div><em>${num(n)} of ${num(visits)} · ${pct(n, visits)}</em></div>`).join('\n')}
</div>
<p class="note">what visits did. a visit is each time someone opens the site. each line is a share of <b>all visits</b>, not of the line above. the steps don’t have to happen in order: a visit can open a piece straight from the home page without searching, or click through to a shop without saving anything, so a lower line can be bigger than the one above it. a click through to a shop is a click, not a sale.</p>
<div class="tiles" style="margin-top:14px">
  <div class="tile"><b>${num(t.search ?? 0)}</b><span>searches</span></div>
  <div class="tile"><b>${num(t.view ?? 0)}</b><span>product pages viewed</span></div>
  <div class="tile"><b>${num(t.save ?? 0)}</b><span>pieces saved to wardrobes</span></div>
  <div class="tile"><b>${num(t.wardrobe_buy ?? 0)}</b><span>“buy whole wardrobe” presses</span></div>
  <div class="tile"><b>${num(Number(s.browsers?.returned ?? 0))}</b><span>browsers that came back on a later day (only ones that said yes to the counting cookie)</span></div>
</div>
<div class="cols" style="margin-top:16px">
  <div><h3>top shops by clicks out</h3><div class="scroll"><table><tr><th>shop</th><th class="n">views</th><th class="n">clicks out</th></tr>
  ${topShops.map(([name, v]) => `<tr><td><a class="dl" href="/api/admin/stats?days=${s.days ?? 'all'}&shop=${encodeURIComponent(name)}">${cell(name)}</a></td><td class="n">${num(v.views)}</td><td class="n">${num(v.out)}</td></tr>`).join('') || '<tr><td colspan="3">nothing counted yet</td></tr>'}</table></div></div>
  <div><h3>top searches</h3><div class="scroll"><table><tr><th>search</th><th class="n">times</th></tr>
  ${topSearches.map((r) => `<tr><td>${cell(r.term)}</td><td class="n">${num(Number(r.n))}</td></tr>`).join('') || '<tr><td colspan="2">nothing counted yet</td></tr>'}</table></div></div>
</div>

<h2 id="links">links</h2>
<div class="links">
${ADMIN_LINKS.map((g) => `<div><h3>${cell(g.group)}</h3>${g.links.map(([label, href]) => `<a href="${escapeHtml(href)}"${href.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${cell(label)}</a>`).join('')}</div>`).join('\n')}
</div>
<p class="note">purchases and commission only show in the affiliate dashboards and in each shop’s own analytics (tagged <b>utm_source=shroo</b>), never on shroo itself.</p>
</main></body></html>`;
}
