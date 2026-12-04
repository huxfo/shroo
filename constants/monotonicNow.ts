/**
 * `Date.now()`, guaranteed to strictly increase on every call from this
 * module — two edits made microseconds apart on the same device (well within
 * one JS-clock millisecond) still get distinguishable `updatedAt` values, so
 * "most recent" ordering and tie-breaks stay meaningful without needing a
 * separate counter. Still a real wall-clock timestamp (just nudged forward by
 * at most a few ms under heavy load), so it's meaningful across devices too.
 */
let last = 0;

export function monotonicNow(): number {
  const now = Date.now();
  last = now > last ? now : last + 1;
  return last;
}
