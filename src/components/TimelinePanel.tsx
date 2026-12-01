import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2, PanelProps } from '@grafana/data';
import { useStyles2 } from '@grafana/ui';
import { EventTimelineOptions } from '../types';

const getStyles = (theme: GrafanaTheme2) => ({
  empty: css({
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: theme.colors.text.secondary,
  }),
});

/** Events of the queries on a time axis, in lanes. */
export const TimelinePanel = ({ width, height }: PanelProps<EventTimelineOptions>) => {
  const styles = useStyles2(getStyles);
  return (
    <div className={styles.empty} style={{ width, height }} data-testid="event-timeline-empty">
      No events in this time range
    </div>
  );
};
