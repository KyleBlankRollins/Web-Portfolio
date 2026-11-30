/**
 * Scales: small functions from a data value to a pixel position.
 *
 * DOM-free so the tests run under Vitest's node environment.
 */

export interface LinearScale {
  (value: number): number;
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
}

/** Maps `domain` onto `range` linearly. A zero-width domain maps to the middle of the range. */
export function linearScale(
  domain: readonly [number, number],
  range: readonly [number, number]
): LinearScale {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  const span = d1 - d0;
  const scale = ((value: number) =>
    span === 0
      ? (r0 + r1) / 2
      : r0 + ((value - d0) / span) * (r1 - r0)) as LinearScale;
  return Object.assign(scale, { domain, range });
}

/**
 * A round step (1, 2 or 5 times a power of ten) that splits `min`..`max`
 * into about `count` intervals.
 */
export function tickStep(min: number, max: number, count: number): number {
  const span = Math.abs(max - min);
  if (span === 0 || !Number.isFinite(span)) return 1;
  const raw = span / Math.max(1, count);
  const power = 10 ** Math.floor(Math.log10(raw));
  const error = raw / power;
  const multiple = error >= 7.5 ? 10 : error >= 3.5 ? 5 : error >= 1.5 ? 2 : 1;
  return multiple * power;
}

/** Decimal places needed to print multiples of `step` exactly. */
export function stepDecimals(step: number): number {
  return Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
}

function roundTo(value: number, decimals: number): number {
  const rounded = Number(value.toFixed(decimals));
  return rounded === 0 ? 0 : rounded; // no -0
}

/** Widens `min`..`max` outward to the nearest multiples of a round step. */
export function niceDomain(
  min: number,
  max: number,
  count: number
): { domain: [number, number]; step: number } {
  const step = tickStep(min, max, count);
  const decimals = stepDecimals(step);
  return {
    domain: [
      roundTo(Math.floor(min / step + 1e-9) * step, decimals),
      roundTo(Math.ceil(max / step - 1e-9) * step, decimals),
    ],
    step,
  };
}

/** Every multiple of `step` from `min` to `max`, inclusive, without float noise. */
export function ticks(min: number, max: number, step: number): number[] {
  const decimals = stepDecimals(step);
  const first = Math.ceil(min / step - 1e-9);
  const last = Math.floor(max / step + 1e-9);
  const values: number[] = [];
  for (let i = first; i <= last; i++) values.push(roundTo(i * step, decimals));
  return values;
}

export interface BandScale {
  /** Start of the band for `key`. Throws for an unknown key. */
  (key: string): number;
  readonly bandwidth: number;
  readonly step: number;
}

/**
 * Splits `range` into one equal band per key, in order. Padding is a
 * fraction of the step: `paddingInner` between bands, `paddingOuter` at
 * both ends.
 */
export function bandScale(
  keys: readonly string[],
  range: readonly [number, number],
  { paddingInner = 0, paddingOuter = 0 } = {}
): BandScale {
  const [r0, r1] = range;
  const n = keys.length;
  const step =
    n === 0 ? 0 : (r1 - r0) / Math.max(1, n - paddingInner + paddingOuter * 2);
  const bandwidth = step * (1 - paddingInner);
  const index = new Map(keys.map((key, i) => [key, i]));
  const scale = ((key: string) => {
    const i = index.get(key);
    if (i === undefined) throw new RangeError(`Unknown band "${key}"`);
    return r0 + step * paddingOuter + step * i;
  }) as BandScale;
  return Object.assign(scale, { bandwidth, step });
}

export interface Segment {
  /** Index of the value this segment draws. Zero values draw no segment. */
  index: number;
  x: number;
  width: number;
}

/** Narrowest a segment gets when it gives up width to a gap. */
const MIN_SEGMENT = 1;

/**
 * Lays values end to end from `start` to `end` in proportion, then opens a
 * `gap` at each boundary between two drawn segments.
 *
 * Boundaries stay at their true positions; the gap is cut from the segment
 * on the left when it can spare it, otherwise from the one on the right.
 * So a sliver beside a wide neighbour keeps its true width, and no segment
 * is ever drawn wider than its value. Two slivers side by side share
 * whatever gap they can afford.
 */
export function stackSegments(
  values: readonly number[],
  start: number,
  end: number,
  gap: number
): Segment[] {
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  if (total <= 0) return [];
  const scale = linearScale([0, total], [start, end]);

  const segments: Segment[] = [];
  let cumulative = 0;
  values.forEach((value, index) => {
    if (value <= 0) return;
    const x = scale(cumulative);
    cumulative += value;
    segments.push({ index, x, width: scale(cumulative) - x });
  });

  for (let k = 0; k < segments.length - 1; k++) {
    const left = segments[k];
    const right = segments[k + 1];
    if (left.width - gap >= MIN_SEGMENT) {
      left.width -= gap;
    } else if (right.width - gap >= MIN_SEGMENT) {
      right.x += gap;
      right.width -= gap;
    } else {
      const fromLeft = Math.max(0, Math.min(gap / 2, left.width - 0.5));
      const fromRight = Math.max(0, Math.min(gap / 2, right.width - 0.5));
      left.width -= fromLeft;
      right.x += fromRight;
      right.width -= fromRight;
    }
  }
  return segments;
}
