import { DataFrame, Field } from '@grafana/data';

/** Field whose name or display name is `name`, ignoring case. */
export function findField(frame: DataFrame, name: string | undefined): Field | undefined {
  const wanted = name?.trim().toLowerCase();
  if (!wanted) {
    return undefined;
  }
  return frame.fields.find((f) => f.name.toLowerCase() === wanted || f.config.displayName?.toLowerCase() === wanted);
}

/** Name of a field as the user sees it. */
export const fieldName = (field: Field) => field.config.displayName || field.name;

/**
 * Epoch ms of a timestamp: a date, an ISO string, or a number of seconds, milliseconds, microseconds or nanoseconds
 * since the epoch, told apart by their size (a time in milliseconds before 1973 would be read as seconds).
 */
export function toEpochMs(value: unknown): number | undefined {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.getTime() : undefined;
  }
  if (typeof value === 'string') {
    const text = value.trim();
    if (/^-?\d+(\.\d+)?$/.test(text)) {
      return toEpochMs(Number(text));
    }
    const ms = Date.parse(text);
    return text && Number.isFinite(ms) ? ms : undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return undefined;
  }
  const size = Math.abs(value);
  if (size >= 1e17) {
    return Math.round(value / 1e6);
  }
  if (size >= 1e14) {
    return Math.round(value / 1e3);
  }
  if (size < 1e11) {
    return Math.round(value * 1000);
  }
  return value;
}

/** Text of a value; nothing for an empty value. */
export function toText(value: unknown): string | undefined {
  if (value === null || value === undefined || value === '') {
    return undefined;
  }
  if (typeof value === 'object') {
    return JSON.stringify(value);
  }
  return String(value);
}

/** Tags of an array, or of a comma-separated string. */
export function splitTags(value: unknown): string[] | undefined {
  const items = Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [];
  const tags = items.map((t) => toText(t)?.trim()).filter((t): t is string => Boolean(t));
  return tags.length ? tags : undefined;
}

/** Short stable id of some values (FNV-1a), for events without one. */
export function hashId(parts: unknown[]): string {
  let hash = 0x811c9dc5;
  const text = parts.map((p) => String(p)).join('\u0000');
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** First line of a text, shortened to `max` characters with an ellipsis. */
export function firstLine(text: string, max = 120): string {
  const line = text.split('\n')[0].trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}
