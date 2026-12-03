import { dateTimeForTimeZone, dateTimeFormat } from '@grafana/data';
import { formatDelta, formatDuration, timeFormatter } from './format';

const S = 1000;
const MIN = 60 * S;
const H = 60 * MIN;
const D = 24 * H;

describe('formatDuration', () => {
  it.each([
    [0, '0 s'],
    [45 * S, '45 s'],
    [6 * MIN, '6 min'],
    [6 * MIN + 30 * S, '6 min 30 s'],
    [35 * MIN, '35 min'],
    [H + 5 * MIN, '1 h 5 min'],
    [2 * H + 10 * MIN + 20 * S, '2 h 10 min'],
    [2 * D + 3 * H + 5 * MIN, '2 d 3 h'],
    [500, '500 ms'],
  ])('writes %p ms as %p', (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });

  it('writes a negative duration with a minus sign', () => {
    expect(formatDuration(-(2 * H + 10 * MIN))).toBe('-2 h 10 min');
  });
});

describe('formatDelta', () => {
  it('writes a duration from the first marker with its sign', () => {
    expect(formatDelta(6 * MIN)).toBe('+6 min');
    expect(formatDelta(-(2 * H + 10 * MIN))).toBe('-2 h 10 min');
    expect(formatDelta(0)).toBe('+0 s');
  });
});

describe('timeFormatter', () => {
  it('writes times as dateTimeFormat does in the time zone, across a change of daylight saving time', () => {
    for (const timeZone of ['utc', 'Europe/Paris', 'America/New_York']) {
      const format = timeFormatter((ms) => dateTimeForTimeZone(timeZone, ms).utcOffset());
      // Around the end of the summer time of Paris, 2026-10-25 at 01:00 UTC.
      for (
        let ms = Date.parse('2026-10-24T22:00:00Z');
        ms < Date.parse('2026-10-25T04:00:00Z');
        ms += 17 * 60_000 + 3_000
      ) {
        expect([timeZone, format(ms)]).toEqual([
          timeZone,
          dateTimeFormat(ms, { format: 'YYYY-MM-DD HH:mm:ss', timeZone }),
        ]);
      }
    }
  });
});
