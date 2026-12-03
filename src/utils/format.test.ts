import { formatDelta, formatDuration } from './format';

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
