import { clusterPoints, severityRank } from './cluster';

const dot = (index: number, x: number, rank = 0, lane = 0, row = 0) => ({ index, lane, row, x, point: true, rank });

describe('clusterPoints', () => {
  it('groups two dots 11 px apart, not 13 px apart', () => {
    expect(clusterPoints([dot(0, 100), dot(1, 111)], 12).groups.map((g) => g.members)).toEqual([[0, 1]]);
    const apart = clusterPoints([dot(0, 100), dot(1, 113)], 12);
    expect(apart.groups).toEqual([]);
    expect(apart.singles).toEqual([0, 1]);
  });

  it('chains dots each close to the next one', () => {
    expect(clusterPoints([dot(0, 100), dot(1, 110), dot(2, 120), dot(3, 200)], 12)).toEqual({
      singles: [3],
      groups: [{ members: [0, 1, 2], lane: 0, row: 0, x: 110, top: 0 }],
    });
  });

  it('gives a group the event of the highest severity, the first of them on a tie', () => {
    expect(clusterPoints([dot(0, 100, 1), dot(1, 105, 3), dot(2, 108, 3)], 12).groups[0].top).toBe(1);
  });

  it('never groups bars, nor dots of different lanes', () => {
    const bar = { index: 1, lane: 0, row: 0, x: 105, point: false, rank: 9 };
    expect(clusterPoints([dot(0, 100), bar, dot(2, 104, 0, 1)], 12)).toEqual({ singles: [0, 1, 2], groups: [] });
  });

  it('groups dots stacked on rows of a lane at the same time, on their first row', () => {
    expect(clusterPoints([dot(0, 100, 0, 0, 1), dot(1, 100, 0, 0, 0)], 12).groups).toEqual([
      { members: [0, 1], lane: 0, row: 0, x: 100, top: 0 },
    ]);
  });

  it('groups nothing with a distance of 0', () => {
    expect(clusterPoints([dot(0, 100), dot(1, 100)], 0).groups).toEqual([]);
  });
});

describe('severityRank', () => {
  it('orders the usual severities, alert states and log levels', () => {
    const order = ['critical', 'error', 'warning', 'info', 'resolved'].map(severityRank);
    expect([...order].sort((a, b) => b - a)).toEqual(order);
    expect(severityRank('Alerting')).toBe(severityRank('critical'));
    expect(severityRank('warn')).toBe(severityRank('warning'));
  });

  it('reads a severity within a longer text, such as a ServiceNow priority', () => {
    expect(severityRank('1 - Critical')).toBe(severityRank('critical'));
  });

  it('ranks numbers by value, above the words, and unknown values last', () => {
    expect(severityRank('7')).toBeGreaterThan(severityRank('3'));
    expect(severityRank('unknown')).toBeLessThan(severityRank('resolved'));
    expect(severityRank(undefined)).toBe(severityRank('unknown'));
  });
});
