import { NormalizedEvent } from '../types';

/**
 * One event per id: the most recent one (the latest start, or the last given at the same start), with the labels of
 * all of them, its own winning. The merged event takes the place of the first one of its id.
 */
export function dedupe(events: NormalizedEvent[]): NormalizedEvent[] {
  const byId = new Map<string, NormalizedEvent>();
  for (const event of events) {
    const kept = byId.get(event.id);
    if (!kept) {
      byId.set(event.id, event);
    } else if (event.time >= kept.time) {
      byId.set(event.id, { ...event, labels: { ...kept.labels, ...event.labels } });
    } else {
      byId.set(event.id, { ...kept, labels: { ...event.labels, ...kept.labels } });
    }
  }
  return byId.size === events.length ? events : [...byId.values()];
}
