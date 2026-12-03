const UNITS: Array<[string, number]> = [
  ['d', 86_400_000],
  ['h', 3_600_000],
  ['min', 60_000],
  ['s', 1000],
];

/** A duration in its two largest units, such as `6 min 30 s` or `2 h 10 min`; under a second, in ms. */
export function formatDuration(ms: number): string {
  if (ms < 0) {
    return `-${formatDuration(-ms)}`;
  }
  if (ms > 0 && ms < 1000) {
    return `${Math.round(ms)} ms`;
  }
  let rest = Math.round(ms / 1000) * 1000;
  const parts: string[] = [];
  for (const [unit, size] of UNITS) {
    const count = Math.floor(rest / size);
    rest -= count * size;
    if (count > 0 || (parts.length > 0 && parts.length < 2)) {
      parts.push(`${count} ${unit}`);
    }
    if (parts.length === 2) {
      break;
    }
  }
  const text = parts.filter((p, i) => i === 0 || !p.startsWith('0 ')).join(' ');
  return text || '0 s';
}

/** A difference of time from the first marker, with its sign: `+6 min`, `-2 h 10 min`. */
export function formatDelta(ms: number): string {
  return ms < 0 ? formatDuration(ms) : `+${formatDuration(ms)}`;
}

const HOUR = 3_600_000;

/**
 * A fast `YYYY-MM-DD HH:mm:ss` formatter of times in a time zone, whose offset from UTC in minutes `utcOffset` gives:
 * the offset is asked once per hour, as time zones change it on whole hours, instead of formatting each time with the
 * time zone library, too slow for thousands of events.
 */
export function timeFormatter(utcOffset: (ms: number) => number): (ms: number) => string {
  const offsets = new Map<number, number>();
  return (ms) => {
    const hour = Math.floor(ms / HOUR);
    let offset = offsets.get(hour);
    if (offset === undefined) {
      offset = utcOffset(ms);
      offsets.set(hour, offset);
    }
    return new Date(ms + offset * 60_000).toISOString().slice(0, 19).replace('T', ' ');
  };
}
