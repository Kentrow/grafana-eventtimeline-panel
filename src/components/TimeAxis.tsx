import React from 'react';
import { dateTimeFormat, GrafanaTheme2, systemDateFormats } from '@grafana/data';
import { TimeZone } from '@grafana/schema';
import { Ticks } from '../layout/scale';

interface Props {
  ticks: Ticks;
  toPx: (ms: number) => number;
  /** Baseline of the tick labels. */
  y: number;
  timeZone: TimeZone;
  theme: GrafanaTheme2;
}

/** Labels of the ticks of the time axis, in the date formats and time zone of the dashboard. */
export const TimeAxis = ({ ticks, toPx, y, timeZone, theme }: Props) => {
  const format = systemDateFormats.interval[ticks.unit];
  return (
    <g data-testid="time-axis" fontSize={theme.typography.pxToRem(12)} fill={theme.colors.text.secondary}>
      {ticks.values.map((ms) => (
        <text key={ms} x={toPx(ms)} y={y} textAnchor="middle">
          {dateTimeFormat(ms, { format, timeZone })}
        </text>
      ))}
    </g>
  );
};
