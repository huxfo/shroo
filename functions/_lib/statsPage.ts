/**
 * The stats page Sam opens at /api/admin/stats: the funnel from visit to
 * click-through to a shop, by day or week, plus top shops and searches.
 * Plain server-rendered HTML, so it works in any browser with no app code.
 */
import type { D1Database } from './cf';
import { escapeHtml } from './http';

export type KindTotal = { kind: string; n: number; items: number; value_minor: number };
export type PeriodRow = { period: string; kind: string; n: number };
export type ShopRow = { shop: string; kind: string; n: number; value_minor: number };
export type SearchRow = { term: string; n: number };
export type ArrivalRow = { source: string; n: number };

export type StatsData = {
  days: number | null;
  by: 'day' | 'week';
  totals: KindTotal[];
  periods: PeriodRow[];
  shops: ShopRow[];
  searches: SearchRow[];
  /** Visits from tagged links ("sticker/laptop"), most first. */
  arrivals: ArrivalRow[];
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
  const [totals, periods, shops, searches, arrivals] = await Promise.all([
    db
      .prepare('SELECT kind, SUM(n) AS n, SUM(items) AS items, SUM(value_minor) AS value_minor FROM stats_daily WHERE day >= ? GROUP BY kind')
      .bind(since)
      .all<KindTotal>(),
    db
      .prepare(`SELECT ${period} AS period, kind, SUM(n) AS n FROM stats_daily WHERE day >= ? GROUP BY period, kind ORDER BY period DESC`)
      .bind(since)
      .all<PeriodRow>(),
    db
      .prepare(`SELECT shop, kind, SUM(n) AS n, SUM(value_minor) AS value_minor FROM stats_daily WHERE day >= ? AND shop != '' AND kind != 'arrival' GROUP BY shop, kind`)
      .bind(since)
      .all<ShopRow>(),
    db
      .prepare('SELECT term, SUM(n) AS n FROM stats_searches WHERE day >= ? GROUP BY term ORDER BY n DESC, term LIMIT 40')
      .bind(since)
      .all<SearchRow>(),
    db
      .prepare(`SELECT shop AS source, SUM(n) AS n FROM stats_daily WHERE day >= ? AND kind = 'arrival' GROUP BY shop ORDER BY n DESC, shop LIMIT 40`)
      .bind(since)
      .all<ArrivalRow>(),
  ]);
  return { days, by, totals: totals.results, periods: periods.results, shops: shops.results, searches: searches.results, arrivals: arrivals.results };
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
  .funnel div{display:grid;grid-template-columns:170px 1fr 110px;align-items:center;gap:12px;margin:6px 0;font-size:14px}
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
  const periodNames = [...new Set(d.periods.map((p) => p.period))];
  const periodRows = periodNames
    .map((p) => {
      const k = byKind(d.periods.filter((r) => r.period === p));
      return `<tr><td>${escapeHtml(p)}</td><td>${num(k.visit ?? 0)}</td><td>${num(k.search ?? 0)}</td><td>${num(k.view ?? 0)}</td><td>${num(k.save ?? 0)}</td><td>${num((k.buy ?? 0) + (k.cart ?? 0))}</td><td>${num(k.reach_buy ?? 0)}</td><td>${pct(k.reach_buy ?? 0, k.visit ?? 0)}</td></tr>`;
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

  const arrivalRows = (d.arrivals ?? []).map((a) => `<tr><td>${escapeHtml(a.source)}</td><td>${num(Number(a.n))}</td><td>${pct(Number(a.n), visits)}</td></tr>`).join('');
  const searchRows = d.searches.map((s) => `<tr><td>${escapeHtml(s.term)}</td><td>${num(Number(s.n))}</td></tr>`).join('');
  const csv = `?days=${d.days ?? 'all'}&by=${d.by}&format=csv`;

  return `<!doctype html>
<html lang="en-GB"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>shroo · stats</title>
${STYLE}</head><body><main>
<h1>shroo stats</h1>
<p class="sub">${range} · counted anonymously, no cookies · <a class="dl" href="${csv}">download CSV</a> · <a class="dl" href="?days=${d.days ?? 'all'}&format=csv&list=searches">searches CSV</a></p>
<nav>
  ${RANGES.map((n) => link(n, d.by, `${n} days`, d.days === n)).join('')}${link(null, d.by, 'all time', d.days === null)}
  &nbsp;${link(d.days, 'day', 'by day', d.by === 'day')}${link(d.days, 'week', 'by week', d.by === 'week')}
</nav>

<div class="tiles">
  <div class="tile"><b>${num(visits)}</b><span>visits</span></div>
  <div class="tile"><b>${pct(t.reach_buy ?? 0, visits)}</b><span>of visits clicked through to a shop</span></div>
  <div class="tile"><b>${num(clicksOut)}</b><span>clicks through to shops</span></div>
</div>

<h2>funnel</h2>
<div class="funnel">
${funnel.map(([label, n, hint]) => `<div title="${escapeHtml(hint)}"><span>${label}</span><div class="bar" style="width:${((n / top) * 100).toFixed(1)}%"></div><em>${num(n)} · ${pct(n, top)}</em></div>`).join('\n')}
</div>

<h2>everything counted</h2>
<div class="tiles">
  <div class="tile"><b>${num(t.search ?? 0)}</b><span>searches</span></div>
  <div class="tile"><b>${num(t.view ?? 0)}</b><span>product pages viewed</span></div>
  <div class="tile"><b>${num(t.save ?? 0)}</b><span>pieces saved to wardrobes</span></div>
  <div class="tile"><b>${num(t.buy ?? 0)}</b><span>“buy” clicks (one piece)</span></div>
  <div class="tile"><b>${num(t.cart ?? 0)}</b><span>“buy all” clicks · ${num(itemsIn('cart'))} pieces</span></div>
  <div class="tile"><b>${num(t.wardrobe_buy ?? 0)}</b><span>“buy whole wardrobe” presses</span></div>
  <div class="tile"><b>${num(t.shop_visit ?? 0)}</b><span>clicks to a shop’s home page</span></div>
</div>

<h2>by ${d.by}</h2>
<div class="scroll"><table><tr><th>${d.by === 'week' ? 'week from' : 'day'}</th><th>visits</th><th>searches</th><th>views</th><th>saves</th><th>buy clicks</th><th>visits that clicked out</th><th>click-through</th></tr>
${periodRows || '<tr><td colspan="8">nothing counted yet</td></tr>'}</table></div>

<h2>shops</h2>
<div class="scroll"><table><tr><th>shop</th><th>views</th><th>saves</th><th>clicks out</th><th>£ of pieces clicked</th></tr>
${shopRows || '<tr><td colspan="5">nothing counted yet</td></tr>'}</table></div>

<h2>where visits came from</h2>
<p class="note">visits that opened a tagged link, by its utm_source/utm_campaign. the sticker QR codes are sticker/laptop, sticker/simple and sticker/models. untagged visits aren’t listed.</p>
<div class="scroll"><table><tr><th>link</th><th>visits</th><th>of all visits</th></tr>
${arrivalRows || '<tr><td colspan="3">no tagged visits yet</td></tr>'}</table></div>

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
