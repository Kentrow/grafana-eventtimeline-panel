import { severityRank } from './cluster';

interface Legendable {
  severity?: string;
  type: string;
}

export interface LegendEntries {
  /** Severities met, by decreasing severity, with the colour of their first event. */
  severities: Array<{ value: string; color: string; count: number }>;
  /** Types met, in the order of their first event. */
  types: Array<{ value: string; count: number }>;
}

/** Entries of the legend: the severities and the types of the events. */
export function legendEntries(events: Legendable[], colors: string[]): LegendEntries {
  const severities = new Map<string, { value: string; color: string; count: number }>();
  const types = new Map<string, { value: string; count: number }>();
  events.forEach((event, i) => {
    if (event.severity !== undefined) {
      const entry = severities.get(event.severity) ?? { value: event.severity, color: colors[i], count: 0 };
      entry.count++;
      severities.set(event.severity, entry);
    }
    const type = types.get(event.type) ?? { value: event.type, count: 0 };
    type.count++;
    types.set(event.type, type);
  });
  return {
    severities: [...severities.values()].sort((a, b) => severityRank(b.value) - severityRank(a.value)),
    types: [...types.values()],
  };
}

export interface Hidden {
  severities: Set<string>;
  types: Set<string>;
}

/** Whether an event is shown: neither its severity nor its type is hidden from the legend. */
export function isShown(event: Legendable, hidden: Hidden): boolean {
  return !hidden.types.has(event.type) && (event.severity === undefined || !hidden.severities.has(event.severity));
}
