/**
 * Central data-quality / status model.
 *
 * Every trust-sensitive value Shroo shows carries exactly one status, and this
 * module is the only place that decides which. The UI renders it through
 * `<DataStatusPill>` and `<DataStatusNote>` so the labelling is identical
 * everywhere.
 *
 * The model used to have a harder job than it should have. The app showed a
 * fabricated value for almost everything it couldn't source — a hashed fabric, a
 * hashed A–D ethics grade, invented fit reviews from invented shoppers, a full
 * size run marked available whenever stock was unrecorded — and the status
 * pills were doing the work of warning people that what they were reading
 * wasn't real.
 *
 * Those values are gone rather than labelled. What's left is:
 *
 *   - **retailer-sourced** (price, availability, colour, link, material,
 *     description) — read live from the shop, per product, and stamped with the
 *     time it was read. `verified` when confirmed, `unavailable` when we tried
 *     and couldn't, and the product's own `availability` says which;
 *   - **Shroo-derived** (the size suggestion from the user's own measurements) —
 *     `estimated`, and only ever shown as a starting point.
 *
 * Nothing is `demo` any more because nothing is invented any more.
 *
 * No app imports here — pure data — so nothing that imports this can cycle.
 */

export type DataStatus =
  /** Read from the retailer's own listing, with a timestamp. */
  | 'verified'
  /** Worked out by Shroo from what the user told us. A guide, never a fact. */
  | 'estimated'
  /** Read from the retailer a while ago; it may have moved since. */
  | 'stale'
  /** Shroo can't show or confirm this — no readable source, a failed check, a pulled listing. */
  | 'unavailable';

export type StatusTone = 'quiet' | 'estimate' | 'warn';

export type DataStatusMeta = {
  status: DataStatus;
  /** one lowercase word for a pill/chip */
  pill: string;
  /** short caption-friendly phrase */
  label: string;
  /** one plain sentence: what this status means for the value it sits on */
  blurb: string;
  /** visual weight for the pill — maps to a palette treatment in <DataStatusPill> */
  tone: StatusTone;
};

export const DATA_STATUS: Record<DataStatus, DataStatusMeta> = {
  verified: {
    status: 'verified',
    pill: 'live',
    label: 'from the shop just now',
    blurb: 'Read from the retailer’s own listing moments ago.',
    tone: 'quiet',
  },
  estimated: {
    status: 'estimated',
    pill: 'estimate',
    label: 'Shroo’s estimate',
    blurb:
      'Worked out by Shroo from the measurements you gave — not provided or checked by the brand. A starting point, not a fact.',
    tone: 'estimate',
  },
  stale: {
    status: 'stale',
    pill: 'last checked',
    label: 'checked a while ago',
    blurb: 'This came from the shop earlier and hasn’t been re-checked — it may have changed.',
    tone: 'estimate',
  },
  unavailable: {
    status: 'unavailable',
    pill: 'not confirmed',
    label: 'not confirmed',
    blurb: 'Shroo couldn’t confirm this. Check the shop’s own page before relying on it.',
    tone: 'warn',
  },
};

/** Fixed display order when several statuses appear together. */
export const STATUS_ORDER: DataStatus[] = ['verified', 'stale', 'estimated', 'unavailable'];

// -------------------------------------------------------------------------
//  The audit — every trust-sensitive field and where it stands
// -------------------------------------------------------------------------

export type AuditedField =
  // --- retailer-sourced: as trustworthy as the last successful read ---
  | 'price'
  | 'availability'
  | 'retailerLink'
  | 'color'
  | 'material'
  | 'description'
  // --- Shroo-derived ---
  | 'sizeGuidance';

type FieldSpec = {
  source: 'retailer' | 'shroo';
  /** For `shroo` fields, the fixed status. `retailer` fields take the product's. */
  fixed?: Extract<DataStatus, 'estimated'>;
  /** what the value is, in one phrase — for notes and screen-reader labels */
  what: string;
};

export const AUDIT: Record<AuditedField, FieldSpec> = {
  price: { source: 'retailer', what: 'the price and any “was” price' },
  availability: { source: 'retailer', what: 'which sizes are in stock' },
  retailerLink: { source: 'retailer', what: 'the link out to the shop' },
  color: { source: 'retailer', what: 'the colour name' },
  material: { source: 'retailer', what: 'the fabric, in the shop’s own words' },
  description: { source: 'retailer', what: 'the product description from the shop' },

  sizeGuidance: { source: 'shroo', fixed: 'estimated', what: 'the size suggestion' },
};

/**
 * The status of one audited field. `providerStatus` is the *product's* status —
 * `verified` / `stale` / `unavailable` as reported by its `availability` and
 * `verifiedAt` — not a global setting, because freshness is now per product.
 */
export function statusOf(field: AuditedField, productStatus?: DataStatus): DataStatusMeta {
  const spec = AUDIT[field];
  if (spec.source === 'retailer') return DATA_STATUS[productStatus ?? 'unavailable'];
  return DATA_STATUS[spec.fixed ?? 'estimated'];
}

/** The distinct statuses across a set of fields, in {@link STATUS_ORDER}. */
export function distinctStatuses(fields: AuditedField[], productStatus?: DataStatus): DataStatusMeta[] {
  const seen = new Map<DataStatus, DataStatusMeta>();
  for (const f of fields) {
    const m = statusOf(f, productStatus);
    if (!seen.has(m.status)) seen.set(m.status, m);
  }
  return STATUS_ORDER.filter((s) => seen.has(s)).map((s) => seen.get(s)!);
}
