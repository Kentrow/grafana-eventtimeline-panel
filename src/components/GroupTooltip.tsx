import React from 'react';
import { css } from '@emotion/css';
import { dateTimeFormat, GrafanaTheme2 } from '@grafana/data';
import { TimeZone } from '@grafana/schema';
import { useStyles2 } from '@grafana/ui';
import { severityRank } from '../layout/cluster';
import { formatDuration } from '../utils/format';
import { NormalizedEvent } from '../types';

interface Props {
  events: NormalizedEvent[];
  colors: string[];
  timeZone: TimeZone;
}

/** Summary of a group of events: count, time covered, and count by severity. */
export const GroupTooltip = ({ events, colors, timeZone }: Props) => {
  const styles = useStyles2(getStyles);
  const from = Math.min(...events.map((e) => e.time));
  const to = Math.max(...events.map((e) => e.time));
  const bySeverity = new Map<string, { count: number; color: string }>();
  events.forEach((e, i) => {
    const key = e.severity ?? 'no severity';
    const entry = bySeverity.get(key) ?? { count: 0, color: colors[i] };
    entry.count++;
    bySeverity.set(key, entry);
  });
  const format = (ms: number) => dateTimeFormat(ms, { format: 'YYYY-MM-DD HH:mm:ss', timeZone });
  return (
    <div data-testid="group-tooltip">
      <strong>{events.length} events</strong>
      <div className={styles.range}>
        {format(from)} to {format(to)} ({formatDuration(to - from)})
      </div>
      <table className={styles.table}>
        <tbody>
          {[...bySeverity]
            .sort(([a], [b]) => severityRank(b) - severityRank(a))
            .map(([severity, { count, color }]) => (
              <tr key={severity}>
                <th>
                  <span className={styles.swatch} style={{ background: color }} />
                  {severity}
                </th>
                <td>{count}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  range: css({ color: theme.colors.text.secondary }),
  table: css({
    marginTop: theme.spacing(0.5),
    th: { fontWeight: theme.typography.fontWeightRegular, paddingRight: theme.spacing(2), textAlign: 'left' },
    td: { textAlign: 'right' },
  }),
  swatch: css({
    display: 'inline-block',
    width: 8,
    height: 8,
    borderRadius: '50%',
    marginRight: theme.spacing(0.75),
  }),
});
