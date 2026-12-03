import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { Icon, Tooltip, useStyles2 } from '@grafana/ui';
import { NormalizeWarning } from '../types';

const MAX_LISTED = 20;

/** Discreet icon in a corner of the panel, the list of data warnings on hover. It never blocks the drawing. */
export const WarningIndicator = ({ warnings }: { warnings: NormalizeWarning[] }) => {
  const styles = useStyles2(getStyles);
  if (warnings.length === 0) {
    return null;
  }
  const title = `${warnings.length} data ${warnings.length === 1 ? 'warning' : 'warnings'}`;
  const content = (
    <div data-testid="warnings-list">
      <strong>{title}</strong>
      <ul className={styles.list}>
        {warnings.slice(0, MAX_LISTED).map((w, i) => (
          <li key={i}>{w.refId ? `Query ${w.refId}: ${w.message}` : w.message}</li>
        ))}
      </ul>
      {warnings.length > MAX_LISTED && <div>and {warnings.length - MAX_LISTED} more</div>}
    </div>
  );
  return (
    <Tooltip content={content} placement="bottom-end" interactive>
      <button type="button" className={styles.button} data-testid="warnings" aria-label={title}>
        <Icon name="exclamation-triangle" />
        <span>{warnings.length}</span>
      </button>
    </Tooltip>
  );
};

const getStyles = (theme: GrafanaTheme2) => ({
  button: css({
    position: 'absolute',
    top: theme.spacing(0.5),
    right: theme.spacing(0.5),
    zIndex: 1,
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    padding: theme.spacing(0.25, 0.75),
    border: 'none',
    borderRadius: theme.shape.radius.default,
    background: theme.colors.background.secondary,
    color: theme.colors.warning.text,
    fontSize: theme.typography.pxToRem(12),
    cursor: 'default',
  }),
  list: css({
    margin: theme.spacing(0.5, 0, 0),
    paddingLeft: theme.spacing(2),
    maxWidth: 420,
  }),
});
