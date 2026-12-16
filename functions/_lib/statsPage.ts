/**
 * The stats page Sam opens at /api/admin/stats: what visits did, from visit to
 * click-through to a shop, by day or week, plus top shops and searches.
 * Plain server-rendered HTML, so it works in any browser with no app code.
 */
import type { D1Database } from './cf';
import { escapeHtml } from './http';

export type KindTotal = { kind: string; n: number; items: number; value_minor: number };
export type PeriodRow = { period: string; kind: string; n: number };
export type ShopRow = { shop: string; kind: string; n: number; value_minor: number };
export type SearchRow = { term: string; n: number };

/** Only browsers that said yes to the counting cookie. */
export type Browsers = {
  browsers: number;
  new_browsers: number;
  returned: number;
  visits: number;
  searched: number;
  viewed: number;
  saved: number;
  clicked: number;
  clicked_on_return: number;
};
export type BrowserPeriodRow = { period: string; browsers: number };

export type StatsData = {
  days: number | null;
  browsers?: Browsers;
  browserPeriods?: BrowserPeriodRow[];
  by: 'day' | 'week';
  totals: KindTotal[];
  periods: PeriodRow[];
  shops: ShopRow[];
  searches: SearchRow[];
};

export const RANGES = [7, 30, 90] as const;

/** The first day counted, or null for all time. */
export function sinceDay(days: number | null, now = new Date()): string {
  if (!days) return '0000-00-00';
  return new Date(now.getTime() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
}

export async function loadStats(db: D1Database, days: number | null, by: 'day' | 'week', now = new Date()): Promise<StatsData> {
  const since = sinceDay(days, now);
  // A week is named by its Monday.
  const period = by === 'week' ? `date(day, '-6 days', 'weekday 1')` : 'day';
  const [totals, periods, shops, searches, browsers, browserPeriods] = await Promise.all([
    db
      .prepare('SELECT kind, SUM(n) AS n, SUM(items) AS items, SUM(value_minor) AS value_minor FROM stats_daily WHERE day >= ? GROUP BY kind')
      .bind(since)
      .all<KindTotal>(),
    db
      .prepare(`SELECT ${period} AS period, kind, SUM(n) AS n FROM stats_daily WHERE day >= ? GROUP BY period, kind ORDER BY period DESC`)
      .bind(since)
      .all<PeriodRow>(),
    db
      .prepare(`SELECT shop, kind, SUM(n) AS n, SUM(value_minor) AS value_minor FROM stats_daily WHERE day >= ? AND shop != '' GROUP BY shop, kind`)
      .bind(since)
      .all<ShopRow>(),
    db
      .prepare('SELECT term, SUM(n) AS n FROM stats_searches WHERE day >= ? GROUP BY term ORDER BY n DESC, term LIMIT 40')
      .bind(since)
      .all<SearchRow>(),
    // Per browser over the range: did it ever search, view, save, click out;
    // was it first seen in the range; did it come back on a later day.
    db
      .prepare(
        `SELECT COUNT(*) AS browsers, SUM(is_new) AS new_browsers, SUM(returned) AS returned, SUM(visits) AS visits,
           SUM(searched) AS searched, SUM(viewed) AS viewed, SUM(saved) AS saved, SUM(clicked) AS clicked, SUM(clicked_on_return) AS clicked_on_return
         FROM (SELECT j.id, MAX(b.first_day >= ?) AS is_new, MAX(j.day > b.first_day) AS returned, SUM(j.visits) AS visits,
                 MAX(j.searched) AS searched, MAX(j.viewed) AS viewed, MAX(j.saved) AS saved, MAX(j.clicked) AS clicked,
                 MAX(j.clicked = 1 AND j.day > b.first_day) AS clicked_on_return
               FROM stats_journeys j JOIN stats_browsers b ON b.id = j.id WHERE j.day >= ? GROUP BY j.id)`,
      )
      .bind(since, since)
      .first<Browsers>(),
    db
      .prepare(`SELECT ${period} AS period, COUNT(DISTINCT id) AS browsers FROM stats_journeys WHERE day >= ? GROUP BY period`)
      .bind(since)
      .all<BrowserPeriodRow>(),
  ]);
  return {
    days,
    by,
    totals: totals.results,
    periods: periods.results,
    shops: shops.results,
    searches: searches.results,
    browsers: browsers ?? undefined,
    browserPeriods: browserPeriods.results,
  };
}

/** Pounds from pence, e.g. £187.00. Only ever the price shown on shroo when someone clicked, never a sale. */
const pounds = (minor: number) => `£${(minor / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const pct = (part: number, whole: number) => (whole ? `${((part / whole) * 100).toFixed(1)}%` : '–');
const num = (n: number) => n.toLocaleString('en-GB');

/** Sums for one period or the whole range, by kind. */
function byKind(rows: { kind: string; n: number }[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const r of rows) out[r.kind] = (out[r.kind] ?? 0) + Number(r.n || 0);
  return out;
}

const STYLE = `<style>
  body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,sans-serif;margin:0;background:#faf7f2;color:#1b1b1b}
  main{max-width:980px;margin:0 auto;padding:28px 20px 60px}
  h1{font-size:28px;margin:0 0 4px;color:#d7261e;letter-spacing:-.5px}
  h2{font-size:17px;margin:36px 0 10px}
  p.sub{margin:0 0 18px;color:#666;font-size:14px}
  nav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:22px}
  nav a{padding:6px 12px;border-radius:999px;border:1px solid #ddd;color:#1b1b1b;text-decoration:none;font-size:14px;background:#fff}
  nav a.on{background:#1b1b1b;color:#fff;border-color:#1b1b1b}
  .tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
  .tile{background:#fff;border-radius:14px;padding:16px 18px;border:1px solid #eee}
  .tile b{display:block;font-size:30px;letter-spacing:-.5px;font-variant-numeric:tabular-nums}
  .tile span{font-size:13px;color:#666}
  .funnel div{display:grid;grid-template-columns:170px 1fr 170px;align-items:center;gap:12px;margin:6px 0;font-size:14px}
  .bar{height:22px;border-radius:6px;background:#d7261e;min-width:2px}
  .funnel em{font-style:normal;color:#666;font-variant-numeric:tabular-nums;text-align:right}
  table{width:100%;border-collapse:collapse;background:#fff;border-radius:12px;overflow:hidden;font-size:14px;border:1px solid #eee}
  th,td{padding:8px 10px;text-align:right;border-bottom:1px solid #f0ece6;font-variant-numeric:tabular-nums}
  th:first-child,td:first-child{text-align:left}
  th{background:#f4efe8;font-weight:600;font-size:13px}
  .scroll{overflow-x:auto}
  .note{font-size:13px;color:#555;line-height:1.5}
  a.dl{color:#d7261e}
</style>`;

/** Returning visitors and journeys: only browsers that said yes to the counting cookie, described as measured. */
function browsersSection(b: Browsers | undefined, allVisits: number): string {
  const n = (k: keyof Browsers) => Number(b?.[k] ?? 0);
  const total = n('browsers');
  const head = `<h2 id="browsers">returning visitors and journeys</h2>
<p class="note">only browsers that said yes to the counting cookie. each is a browser on a device, not a person: someone on a phone and a laptop counts twice, and clearing cookies makes a browser look new. browsers that said no, or didn’t answer, are only in the totals above.</p>`;
  if (!total) return `${head}<p class="note">nothing counted yet.</p>`;
  const journey = [
    ['browsers', total],
    ['searched', n('searched')],
    ['viewed a piece', n('viewed')],
    ['saved to a wardrobe', n('saved')],
    ['clicked through to a shop', n('clicked')],
  ] as const;
  return `${head}
<div class="tiles">
  <div class="tile"><b>${num(total)}</b><span>browsers (unique)</span></div>
  <div class="tile"><b>${num(n('new_browsers'))}</b><span>first seen in this range</span></div>
  <div class="tile"><b>${num(n('returned'))}</b><span>came back on a later day</span></div>
  <div class="tile"><b>${(n('visits') / total).toFixed(1)}</b><span>visits per browser</span></div>
  <div class="tile"><b>${num(n('clicked_on_return'))}</b><span>clicked through to a shop on a later day than their first</span></div>
  <div class="tile"><b>${pct(n('visits'), allVisits)}</b><span>of all visits came from these browsers</span></div>
</div>
<h2>journey, per browser</h2>
<div class="funnel">
${journey.map(([label, v]) => `<div><span>${label}</span><div class="bar" style="width:${((v / total) * 100).toFixed(1)}%"></div><em>${num(v)} of ${num(total)} · ${pct(v, total)}</em></div>`).join('\n')}
</div>
<p class="note">each line is a share of all these browsers, not of the line above, and counts a browser once if it did that at least once in the range, on any visit. the steps don’t have to happen in order, so a lower line can be bigger than the one above it.</p>`;
}

export function renderStatsPage(d: StatsData): string {
  const t = byKind(d.totals);
  const itemsIn = (kind: string) => Number(d.totals.find((r) => r.kind === kind)?.items ?? 0);
  const visits = t.visit ?? 0;
  const clicksOut = (t.buy ?? 0) + (t.cart ?? 0) + (t.shop_visit ?? 0);

  const funnel = [
    ['visits', visits, 'each time someone opens the site'],
    ['searched', t.reach_search ?? 0, 'visits with at least one search'],
    ['viewed a piece', t.reach_view ?? 0, 'visits that opened a product page'],
    ['saved to a wardrobe', t.reach_save ?? 0, 'visits that saved at least one piece'],
    ['clicked through to a shop', t.reach_buy ?? 0, 'visits that clicked at least one link to a shop'],
  ] as const;
  const top = Math.max(1, visits);

  const range = d.days ? `last ${d.days} days` : 'all time';
  const link = (days: number | null, by: string, label: string, on: boolean) =>
    `<a class="${on ? 'on' : ''}" href="?days=${days ?? 'all'}&by=${by}">${label}</a>`;

  // Rows by period, newest first.
  const browsersIn = new Map((d.browserPeriods ?? []).map((r) => [r.period, Number(r.browsers || 0)]));
  const periodNames = [...new Set([...d.periods.map((p) => p.period), ...browsersIn.keys()])].sort().reverse();
  const periodRows = periodNames
    .map((p) => {
      const k = byKind(d.periods.filter((r) => r.period === p));
      return `<tr><td>${escapeHtml(p)}</td><td>${num(k.visit ?? 0)}</td><td>${num(k.search ?? 0)}</td><td>${num(k.view ?? 0)}</td><td>${num(k.save ?? 0)}</td><td>${num((k.buy ?? 0) + (k.cart ?? 0))}</td><td>${num(k.reach_buy ?? 0)}</td><td>${pct(k.reach_buy ?? 0, k.visit ?? 0)}</td><td>${num(browsersIn.get(p) ?? 0)}</td></tr>`;
    })
    .join('');

  const shopNames = [...new Set(d.shops.map((s) => s.shop))];
  const shopRows = shopNames
    .map((name) => {
      const rows = d.shops.filter((s) => s.shop === name);
      const k = byKind(rows);
      const v = rows.filter((r) => r.kind === 'buy' || r.kind === 'cart').reduce((a, r) => a + Number(r.value_minor || 0), 0);
      return { name, views: k.view ?? 0, saves: k.save ?? 0, out: (k.buy ?? 0) + (k.cart ?? 0) + (k.shop_visit ?? 0), v };
    })
    .sort((a, b) => b.out - a.out || b.views - a.views)
    .map(
      (s) =>
        `<tr><td><a class="dl" href="?days=${d.days ?? 'all'}&by=${d.by}&shop=${encodeURIComponent(s.name)}">${escapeHtml(s.name)}</a></td><td>${num(s.views)}</td><td>${num(s.saves)}</td><td>${num(s.out)}</td><td>${pounds(s.v)}</td></tr>`,
    )
    .join('');

  const searchRows = d.searches.map((s) => `<tr><td>${escapeHtml(s.term)}</td><td>${num(Number(s.n))}</td></tr>`).join('');
  const csv = `?days=${d.days ?? 'all'}&by=${d.by}&format=csv`;

  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>shroo · stats</title>
${STYLE}</head><body><main>
<h1>shroo stats</h1>
<p class="sub"><a class="dl" href="/api/admin">← everything</a> · ${range} · counted anonymously · <a class="dl" href="#browsers">returning visitors</a> (cookie, only with a yes) · <a class="dl" href="${csv}">download CSV</a> · <a class="dl" href="?days=${d.days ?? 'all'}&format=csv&list=searches">searches CSV</a></p>
<nav>
  ${RANGES.map((n) => link(n, d.by, `${n} days`, d.days === n)).join('')}${link(null, d.by, 'all time', d.days === null)}
  &nbsp;${link(d.days, 'day', 'by day', d.by === 'day')}${link(d.days, 'week', 'by week', d.by === 'week')}
</nav>

<div class="tiles">
  <div class="tile"><b>${num(visits)}</b><span>visits</span></div>
  <div class="tile"><b>${pct(t.reach_buy ?? 0, visits)}</b><span>of visits clicked through to a shop</span></div>
  <div class="tile"><b>${num(clicksOut)}</b><span>clicks through to shops</span></div>
</div>

<h2>what visits did</h2>
<div class="funnel">
${funnel.map(([label, n, hint]) => `<div title="${escapeHtml(hint)}"><span>${label}</span><div class="bar" style="width:${((n / top) * 100).toFixed(1)}%"></div><em>${num(n)} of ${num(visits)} · ${pct(n, visits)}</em></div>`).join('\n')}
</div>
<p class="note">each line is a share of <b>all visits</b>, not of the line above. the steps don’t have to happen in order: a visit can open a piece straight from the home page without searching, or click through to a shop without saving anything, so a lower line can be bigger than the one above it.</p>

<h2>everything counted</h2>
<div class="tiles">
  <div class="tile"><b>${num(t.search ?? 0)}</b><span>searches</span></div>
  <div class="tile"><b>${num(t.view ?? 0)}</b><span>product pages viewed</span></div>
  <div class="tile"><b>${num(t.save ?? 0)}</b><span>pieces saved to wardrobes</span></div>
  <div class="tile"><b>${num(t.buy ?? 0)}</b><span>“buy” clicks (one piece)</span></div>
  <div class="tile"><b>${num(t.cart ?? 0)}</b><span>“buy all” clicks · ${num(itemsIn('cart'))} pieces</span></div>
  <div class="tile"><b>${num(t.wardrobe_buy ?? 0)}</b><span>“buy whole wardrobe” presses</span></div>
  <div class="tile"><b>${num(t.shop_visit ?? 0)}</b><span>clicks to a shop’s home page</span></div>
  <div class="tile"><b>${num(t.order ?? 0)}</b><span>orders placed on shroo</span></div>
</div>

${browsersSection(d.browsers, visits)}

<h2>by ${d.by}</h2>
<div class="scroll"><table><tr><th>${d.by === 'week' ? 'week from' : 'day'}</th><th>visits</th><th>searches</th><th>views</th><th>saves</th><th>buy clicks</th><th>visits that clicked out</th><th>click-through</th><th>browsers with the cookie</th></tr>
${periodRows || '<tr><td colspan="9">nothing counted yet</td></tr>'}</table></div>

<h2>shops</h2>
<div class="scroll"><table><tr><th>shop</th><th>views</th><th>saves</th><th>clicks out</th><th>£ of pieces clicked</th></tr>
${shopRows || '<tr><td colspan="5">nothing counted yet</td></tr>'}</table></div>

<h2>top searches</h2>
<div class="scroll"><table><tr><th>search</th><th>times</th></tr>
${searchRows || '<tr><td colspan="2">nothing counted yet</td></tr>'}</table></div>

<h2>what this doesn’t show</h2>
<p class="note">purchases. shroo only sees the click to a shop, not whether anything went in a basket or sold. “£ of pieces clicked” is the price shown on shroo when someone clicked, not money spent. Sales show in the affiliate dashboards and in each shop’s own analytics, tagged <b>utm_source=shroo</b>.</p>
</main></body></html>`;
}

/** Daily rows as CSV, one line per day, kind and shop. */
export async function statsCsv(db: D1Database, days: number | null, list: 'events' | 'searches', now = new Date()): Promise<string[][]> {
  const since = sinceDay(days, now);
  if (list === 'searches') {
    const { results } = await db
      .prepare('SELECT day, term, n FROM stats_searches WHERE day >= ? ORDER BY day DESC, n DESC')
      .bind(since)
      .all<{ day: string; term: string; n: number }>();
    return [['day', 'search', 'times'], ...results.map((r) => [r.day, r.term, String(r.n)])];
  }
  const { results } = await db
    .prepare('SELECT day, kind, shop, n, items, value_minor FROM stats_daily WHERE day >= ? ORDER BY day DESC, kind, shop')
    .bind(since)
    .all<{ day: string; kind: string; shop: string; n: number; items: number; value_minor: number }>();
  return [
    ['day', 'what', 'shop', 'count', 'pieces', 'price_of_clicked_pieces_gbp'],
    ...results.map((r) => [r.day, r.kind, r.shop, String(r.n), String(r.items), (Number(r.value_minor) / 100).toFixed(2)]),
  ];
}

export type ShopPeriodRow = { period: string; kind: string; n: number; items: number; value_minor: number };

/** One shop's counts, by day or week, newest first. */
export async function loadShopStats(db: D1Database, shop: string, days: number | null, by: 'day' | 'week', now = new Date()): Promise<ShopPeriodRow[]> {
  const period = by === 'week' ? `date(day, '-6 days', 'weekday 1')` : 'day';
  const { results } = await db
    .prepare(`SELECT ${period} AS period, kind, SUM(n) AS n, SUM(items) AS items, SUM(value_minor) AS value_minor FROM stats_daily WHERE day >= ? AND shop = ? GROUP BY period, kind ORDER BY period DESC`)
    .bind(sinceDay(days, now), shop)
    .all<ShopPeriodRow>();
  return results;
}

/** The page for one shop: what shroo sent its way, by day or week. */
export function renderShopPage(shop: string, days: number | null, by: 'day' | 'week', rows: ShopPeriodRow[]): string {
  const sum = (kinds: string[], f: 'n' | 'items' | 'value_minor', list = rows) =>
    list.filter((r) => kinds.includes(r.kind)).reduce((a, r) => a + Number(r[f] || 0), 0);
  const OUT = ['buy', 'cart', 'shop_visit'];
  const PRICED = ['buy', 'cart'];
  const range = days ? `last ${days} days` : 'all time';
  const q = (dd: number | null, b: string) => `?days=${dd ?? 'all'}&by=${b}&shop=${encodeURIComponent(shop)}`;
  const link = (dd: number | null, b: string, label: string, on: boolean) => `<a class="${on ? 'on' : ''}" href="${q(dd, b)}">${label}</a>`;
  const periodRows = [...new Set(rows.map((r) => r.period))]
    .map((p) => {
      const pr = rows.filter((r) => r.period === p);
      return `<tr><td>${escapeHtml(p)}</td><td>${num(sum(['view'], 'n', pr))}</td><td>${num(sum(['save'], 'n', pr))}</td><td>${num(sum(OUT, 'n', pr))}</td><td>${num(sum(PRICED, 'items', pr))}</td><td>${pounds(sum(PRICED, 'value_minor', pr))}</td></tr>`;
    })
    .join('');
  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>shroo · ${escapeHtml(shop)}</title>
${STYLE}</head><body><main>
<p class="sub"><a class="dl" href="?days=${days ?? 'all'}&by=${by}">← all shops</a></p>
<h1>${escapeHtml(shop)}</h1>
<p class="sub">${range}</p>
<nav>
  ${RANGES.map((n) => link(n, by, `${n} days`, days === n)).join('')}${link(null, by, 'all time', days === null)}
  &nbsp;${link(days, 'day', 'by day', by === 'day')}${link(days, 'week', 'by week', by === 'week')}
</nav>
<div class="tiles">
  <div class="tile"><b>${num(sum(['view'], 'n'))}</b><span>product pages viewed</span></div>
  <div class="tile"><b>${num(sum(OUT, 'n'))}</b><span>clicks through to the shop</span></div>
  <div class="tile"><b>${pounds(sum(PRICED, 'value_minor'))}</b><span>£ of pieces clicked</span></div>
</div>
<h2>by ${by}</h2>
<div class="scroll"><table><tr><th>${by === 'week' ? 'week from' : 'day'}</th><th>views</th><th>saves</th><th>clicks out</th><th>pieces clicked</th><th>£ of pieces clicked</th></tr>
${periodRows || '<tr><td colspan="6">nothing counted yet</td></tr>'}</table></div>
<p class="note">£ of pieces clicked is the price shown on shroo when someone clicked through, not a sale. The shop’s own analytics show what sold, tagged <b>utm_source=shroo</b>.</p>
</main></body></html>`;
}
