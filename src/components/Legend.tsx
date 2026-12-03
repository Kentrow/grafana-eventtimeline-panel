import React from 'react';
import { css, cx } from '@emotion/css';
import { GrafanaTheme2, IconName } from '@grafana/data';
import { Icon, useStyles2 } from '@grafana/ui';
import { Hidden, LegendEntries } from '../layout/legend';

interface Props {
  entries: LegendEntries;
  hidden: Hidden;
  iconOf: (type: string) => IconName | undefined;
  onToggle: (kind: keyof Hidden, value: string) => void;
}

export const LEGEND_HEIGHT = 26;

/** The severities and the types of the events: a click hides or shows their events, without changing the data. */
export const Legend = ({ entries, hidden, iconOf, onToggle }: Props) => {
  const styles = useStyles2(getStyles);
  const item = (kind: keyof Hidden, value: string, count: number, mark: React.ReactNode) => {
    const shown = !hidden[kind].has(value);
    return (
      <button
        key={`${kind}-${value}`}
        type="button"
        aria-pressed={shown}
        className={cx(styles.item, !shown && styles.hidden)}
        onClick={() => onToggle(kind, value)}
      >
        {mark}
        <span>{value}</span>
        <span className={styles.count}>{count}</span>
      </button>
    );
  };
  return (
    <div data-testid="legend" className={styles.legend} style={{ height: LEGEND_HEIGHT }}>
      {entries.severities.map((s) =>
        item('severities', s.value, s.count, <span className={styles.swatch} style={{ background: s.color }} />)
      )}
      {entries.types.map((t) => {
        const icon = iconOf(t.value);
        return item('types', t.value, t.count, icon ? <Icon name={icon} size="sm" /> : <span className={styles.dot} />);
      })}
    </div>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  legend: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    overflowX: 'auto',
    overflowY: 'hidden',
    whiteSpace: 'nowrap',
    padding: theme.spacing(0, 1),
    borderTop: `1px solid ${theme.colors.border.weak}`,
  }),
  item: css({
    display: 'inline-flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    padding: theme.spacing(0.25, 0.75),
    border: 'none',
    borderRadius: theme.shape.radius.default,
    background: 'none',
    color: theme.colors.text.primary,
    fontSize: theme.typography.pxToRem(12),
    cursor: 'pointer',
    '&:hover': { background: theme.colors.action.hover },
  }),
  hidden: css({ opacity: 0.45, textDecoration: 'line-through' }),
  count: css({ color: theme.colors.text.secondary }),
  swatch: css({ width: 10, height: 10, borderRadius: '50%' }),
  dot: css({ width: 6, height: 6, borderRadius: '50%', background: theme.colors.text.secondary }),
});
