import { FieldType, toDataFrame } from '@grafana/data';
import { findField, hashId, splitTags, toEpochMs, toText } from './fields';

const MS = Date.parse('2026-10-30T10:00:00Z');

describe('toEpochMs', () => {
  it.each([
    ['epoch ms', MS, MS],
    ['epoch seconds', MS / 1000, MS],
    ['epoch microseconds', MS * 1000, MS],
    ['epoch nanoseconds', MS * 1e6, MS],
    ['an ISO string', '2026-10-30T10:00:00Z', MS],
    ['an ISO string with an offset', '2026-10-30T12:00:00+02:00', MS],
    ['a numeric string', String(MS), MS],
    ['a nanosecond string, as the tsNs of Loki', '1793354400000000000', MS],
    ['a date', new Date(MS), MS],
  ])('reads %s', (_name, value, expected) => {
    expect(toEpochMs(value)).toBe(expected);
  });

  it.each([null, undefined, '', 'not a date', NaN, {}])('gives nothing for %p', (value) => {
    expect(toEpochMs(value)).toBeUndefined();
  });
});

describe('toText', () => {
  it('keeps strings, writes numbers and booleans, and leaves empty values out', () => {
    expect(toText('warning')).toBe('warning');
    expect(toText(3)).toBe('3');
    expect(toText(false)).toBe('false');
    expect(toText('')).toBeUndefined();
    expect(toText(null)).toBeUndefined();
    expect(toText(undefined)).toBeUndefined();
  });

  it('writes objects and arrays as JSON', () => {
    expect(toText({ a: 1 })).toBe('{"a":1}');
    expect(toText(['a', 'b'])).toBe('["a","b"]');
  });
});

describe('splitTags', () => {
  it('splits a comma-separated string and trims the tags', () => {
    expect(splitTags('deploy, marseille,,prod ')).toEqual(['deploy', 'marseille', 'prod']);
  });

  it('reads an array of tags', () => {
    expect(splitTags(['incident', 3])).toEqual(['incident', '3']);
  });

  it('gives nothing without a tag', () => {
    expect(splitTags('')).toBeUndefined();
    expect(splitTags([])).toBeUndefined();
    expect(splitTags(null)).toBeUndefined();
  });
});

describe('findField', () => {
  const frame = toDataFrame({
    fields: [
      { name: 'Time', type: FieldType.time, values: [] },
      { name: 'sev', type: FieldType.string, values: [], config: { displayName: 'Severity' } },
    ],
  });

  it('finds a field by its name or its display name, ignoring case', () => {
    expect(findField(frame, 'time')?.name).toBe('Time');
    expect(findField(frame, 'severity')?.name).toBe('sev');
    expect(findField(frame, ' SEV ')?.name).toBe('sev');
  });

  it('finds nothing for a missing or empty name', () => {
    expect(findField(frame, 'lane')).toBeUndefined();
    expect(findField(frame, '')).toBeUndefined();
    expect(findField(frame, undefined)).toBeUndefined();
  });
});

describe('hashId', () => {
  it('is stable and differs when a part differs', () => {
    expect(hashId(['Config', MS, 'Change'])).toBe(hashId(['Config', MS, 'Change']));
    expect(hashId(['Config', MS, 'Change'])).not.toBe(hashId(['Config', MS + 1, 'Change']));
    expect(hashId(['a', 'bc'])).not.toBe(hashId(['ab', 'c']));
  });
});
