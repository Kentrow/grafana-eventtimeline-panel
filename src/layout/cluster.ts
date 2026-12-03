/** What the grouping needs of a drawn event. */
export interface Clusterable {
  index: number;
  /** Index of its lane. */
  lane: number;
  row: number;
  /** Centre, in px. */
  x: number;
  /** Instant events only are grouped; bars never are. */
  point: boolean;
  /** Rank of its severity: the highest one colours the group. */
  rank: number;
}

export interface Cluster {
  members: number[];
  lane: number;
  /** First row of its members. */
  row: number;
  /** Middle of its members, in px. */
  x: number;
  /** Member of the highest severity, the first of them on a tie. */
  top: number;
}

/**
 * Groups of the dots of a lane that fall less than `distance` px from the next one: each group replaces its dots by
 * one. Bars, and dots without a close neighbour, stay single.
 */
export function clusterPoints(items: Clusterable[], distance: number): { singles: number[]; groups: Cluster[] } {
  const singles: number[] = items.filter((i) => !i.point).map((i) => i.index);
  const groups: Cluster[] = [];
  const byLane = new Map<number, Clusterable[]>();
  for (const item of items) {
    if (item.point) {
      const lane = byLane.get(item.lane);
      if (lane) {
        lane.push(item);
      } else {
        byLane.set(item.lane, [item]);
      }
    }
  }
  for (const [lane, dots] of byLane) {
    const sorted = [...dots].sort((a, b) => a.x - b.x || a.index - b.index);
    let run: Clusterable[] = [];
    const close = () => {
      if (run.length === 1) {
        singles.push(run[0].index);
      } else if (run.length > 1) {
        const top = run.reduce((best, i) =>
          i.rank > best.rank || (i.rank === best.rank && i.index < best.index) ? i : best
        );
        groups.push({
          members: run.map((i) => i.index).sort((a, b) => a - b),
          lane,
          row: Math.min(...run.map((i) => i.row)),
          x: (run[0].x + run[run.length - 1].x) / 2,
          top: top.index,
        });
      }
      run = [];
    };
    for (const dot of sorted) {
      if (run.length > 0 && dot.x - run[run.length - 1].x >= distance) {
        close();
      }
      run.push(dot);
    }
    close();
  }
  singles.sort((a, b) => a - b);
  return { singles, groups };
}

/** Words of the usual severities, alert states and log levels, from the highest to the lowest. */
const SEVERITY_WORDS: string[][] = [
  ['emergency', 'fatal', 'critical', 'crit', 'disaster', 'alerting', 'firing'],
  ['error', 'err', 'major', 'high'],
  ['warning', 'warn', 'pending', 'average', 'minor', 'medium'],
  ['notice', 'info', 'information', 'low'],
  ['debug', 'trace'],
  ['ok', 'resolved', 'normal', 'recovered', 'success'],
];

/**
 * Rank of a severity, the higher the more severe: numbers by their value, above the words; the usual words, within a
 * longer text too, such as `1 - Critical`; anything else last.
 */
export function severityRank(severity: string | undefined): number {
  const text = severity?.trim().toLowerCase() ?? '';
  if (/^-?\d+(\.\d+)?$/.test(text)) {
    return 100 + Number(text);
  }
  for (let i = 0; i < SEVERITY_WORDS.length; i++) {
    if (SEVERITY_WORDS[i].some((word) => new RegExp(`\\b${word}\\b`).test(text))) {
      return SEVERITY_WORDS.length - i;
    }
  }
  return 0;
}
