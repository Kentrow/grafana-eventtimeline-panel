import React from 'react';
import { GrafanaTheme2 } from '@grafana/data';

interface Props {
  x: number;
  label: string;
  color: string;
  theme: GrafanaTheme2;
}

const CHAR_WIDTH = 6.5;

/** Label of a marker, in a cartouche at the top of the axis. */
export const MarkerLabel = ({ x, label, color, theme }: Props) => {
  const width = label.length * CHAR_WIDTH + 10;
  return (
    <g data-testid="marker">
      <rect x={x - width / 2} y={1} width={width} height={16} rx={3} fill={color} />
      <text
        x={x}
        y={9}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={11}
        fill={theme.colors.getContrastText(color)}
      >
        {label}
      </text>
    </g>
  );
};

/** Line of a marker across the lanes. */
export const MarkerLine = ({ x, height, color }: { x: number; height: number; color: string }) => (
  <line x1={x} x2={x} y1={0} y2={height} stroke={color} strokeWidth={1.5} pointerEvents="none" />
);
