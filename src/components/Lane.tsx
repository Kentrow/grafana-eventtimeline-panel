import React from 'react';
import { GrafanaTheme2 } from '@grafana/data';

interface Props {
  label: string;
  top: number;
  height: number;
  width: number;
  labelWidth: number;
  /** Colour of the border of the lane, from the options. */
  color?: string;
  striped: boolean;
  theme: GrafanaTheme2;
}

const CHAR_WIDTH = 7;

/** Background, separator and label of a lane. The label is cut with an ellipsis, whole in its title. */
export const Lane = ({ label, top, height, width, labelWidth, color, striped, theme }: Props) => {
  const maxChars = Math.max(1, Math.floor((labelWidth - 16) / CHAR_WIDTH));
  const shown = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
  return (
    <g data-lane={label}>
      {striped && <rect x={0} y={top} width={width} height={height} fill={theme.colors.background.secondary} />}
      <line x1={0} x2={width} y1={top + height} y2={top + height} stroke={theme.colors.border.weak} />
      {color && <rect x={0} y={top} width={3} height={height} fill={theme.visualization.getColorByName(color)} />}
      <g>
        <title>{label}</title>
        <text
          data-testid="lane-label"
          x={8}
          y={top + Math.min(height, 24) / 2}
          dominantBaseline="central"
          fontSize={theme.typography.pxToRem(12)}
          fill={theme.colors.text.primary}
        >
          {shown}
        </text>
      </g>
    </g>
  );
};
