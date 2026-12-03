import React from 'react';
import { css } from '@emotion/css';
import { dateTimeFormat, GrafanaTheme2 } from '@grafana/data';
import { TimeZone } from '@grafana/schema';
import { useStyles2 } from '@grafana/ui';
import { formatDuration } from '../utils/format';
import { NormalizedEvent } from '../types';

interface Props {
  event: NormalizedEvent;
  laneLabel: string;
  color: string;
  timeZone: TimeZone;
  /** Difference to the first marker. */
  delta?: { marker: string; text: string };
}

const MAX_LABELS = 12;
const TIME_FORMAT = 'YYYY-MM-DD HH:mm:ss';

/** Card of an event, shown on hover. */
export const EventTooltip = ({ event, laneLabel, color, timeZone, delta }: Props) => {
  const styles = useStyles2(getStyles);
  const time = (ms: number) => dateTimeFormat(ms, { format: TIME_FORMAT, timeZone });
  const open = event.open;
  const rows: Array<[string, string | undefined]> = [
    ['Lane', laneLabel],
    [
      event.timeEnd === undefined ? 'Time' : 'Start',
      `${time(event.time)}${open === 'start' || open === 'both' ? ' (or before)' : ''}`,
    ],
    [
      'End',
      event.timeEnd !== undefined
        ? `${time(event.timeEnd)}${open === 'end' || open === 'both' ? ' (or after)' : ''}`
        : undefined,
    ],
    [
      'Duration',
      event.timeEnd !== undefined
        ? `${formatDuration(event.timeEnd - event.time)}${open ? ' or more' : ''}`
        : undefined,
    ],
    [delta ? `From ${delta.marker}` : '', delta?.text],
    ['Severity', event.severity],
    ['Tags', event.tags?.join(', ')],
  ];
  const labels = Object.entries(event.labels).slice(0, MAX_LABELS);
  return (
    <div data-testid="event-tooltip" className={styles.card}>
      <div className={styles.header}>
        <span className={styles.swatch} style={{ background: color }} />
        <strong>{event.title}</strong>
      </div>
      <table className={styles.table}>
        <tbody>
          {rows
            .filter(([, value]) => value)
            .map(([name, value]) => (
              <tr key={name}>
                <th>{name}</th>
                <td>{value}</td>
              </tr>
            ))}
        </tbody>
      </table>
      {event.text && event.text !== event.title && <div className={styles.text}>{event.text}</div>}
      {labels.length > 0 && (
        <table className={styles.table}>
          <tbody>
            {labels.map(([name, value]) => (
              <tr key={name}>
                <th>{name}</th>
                <td>{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  card: css({
    maxWidth: 420,
  }),
  header: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1),
    marginBottom: theme.spacing(0.5),
  }),
  swatch: css({
    flex: 'none',
    width: 10,
    height: 10,
    borderRadius: '50%',
  }),
  table: css({
    borderCollapse: 'collapse',
    marginTop: theme.spacing(0.5),
    th: {
      paddingRight: theme.spacing(1),
      color: theme.colors.text.secondary,
      fontWeight: theme.typography.fontWeightRegular,
      textAlign: 'left',
      verticalAlign: 'top',
      whiteSpace: 'nowrap',
    },
    td: { wordBreak: 'break-word' },
  }),
  text: css({
    marginTop: theme.spacing(0.5),
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    maxHeight: 160,
    overflow: 'hidden',
  }),
});
