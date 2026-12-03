import { dedupe } from './dedupe';
import { NormalizedEvent } from '../types';

const event = (id: string, time: number, title: string, labels: Record<string, string> = {}): NormalizedEvent => ({
  id,
  lane: 'L',
  type: 'L',
  time,
  title,
  labels,
  sourceRef: { refId: 'A', frameIndex: 0, rowIndex: time },
});

describe('dedupe', () => {
  it('keeps events of different ids as they are, in their order', () => {
    const events = [event('a', 2, 'A'), event('b', 1, 'B')];
    expect(dedupe(events)).toEqual(events);
  });

  it('keeps the most recent event of an id, with the labels of both', () => {
    const merged = dedupe([
      event('a', 1, 'Firing', { severity: 'critical', instance: 'fw-marseille' }),
      event('b', 1, 'Other'),
      event('a', 5, 'Resolved', { severity: 'resolved' }),
    ]);
    expect(merged.map((e) => e.title)).toEqual(['Resolved', 'Other']);
    expect(merged[0].labels).toEqual({ severity: 'resolved', instance: 'fw-marseille' });
    expect(merged[0].sourceRef.rowIndex).toBe(5);
  });

  it('keeps the last one of an id given twice at the same time', () => {
    expect(dedupe([event('a', 1, 'First'), event('a', 1, 'Second')]).map((e) => e.title)).toEqual(['Second']);
  });

  it('keeps the most recent one even when it comes first', () => {
    expect(dedupe([event('a', 5, 'Late'), event('a', 1, 'Early', { x: '1' })])).toMatchObject([
      { title: 'Late', labels: { x: '1' } },
    ]);
  });
});
