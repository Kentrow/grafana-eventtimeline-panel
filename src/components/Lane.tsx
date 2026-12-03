import React from 'react';
import { GrafanaTheme2 } from '@grafana/data';

interface Props {
  name: string;
  label: string;
  top: number;
  height: number;
  width: number;
  labelWidth: number;
  /** Colour of the border of the lane, from the options. */
  color?: string;
  collapsed: boolean;
  striped: boolean;
  theme: GrafanaTheme2;
}

const CHAR_WIDTH = 7;
const CHEVRON = 12;

/**
 * Background, separator and label of a lane. The label, cut with an ellipsis and whole in its title, collapses the lane
 * to one row or expands it on a click.
 */
export const Lane = ({ name, label, top, height, width, labelWidth, color, collapsed, striped, theme }: Props) => {
  const maxChars = Math.max(1, Math.floor((labelWidth - 16 - CHEVRON) / CHAR_WIDTH));
  const shown = label.length > maxChars ? `${label.slice(0, maxChars - 1)}…` : label;
  const y = top + Math.min(height, 24) / 2;
  return (
    <g data-lane={label}>
      {striped && <rect x={0} y={top} width={width} height={height} fill={theme.colors.background.secondary} />}
      <line x1={0} x2={width} y1={top + height} y2={top + height} stroke={theme.colors.border.weak} />
      {color && <rect x={0} y={top} width={3} height={height} fill={theme.visualization.getColorByName(color)} />}
      <g
        data-lane-toggle={name}
        role="button"
        tabIndex={0}
        aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${label}`}
        aria-expanded={!collapsed}
        style={{ cursor: 'pointer' }}
      >
        <title>{label}</title>
        <rect x={0} y={top} width={labelWidth} height={Math.min(height, 24)} fill="transparent" />
        <path
          d={collapsed ? `M8 ${y - 4} l4 4 l-4 4` : `M6 ${y - 2} l4 4 l4 -4`}
          fill="none"
          stroke={theme.colors.text.secondary}
          strokeWidth={1.5}
        />
        <text
          data-testid="lane-label"
          x={8 + CHEVRON}
          y={y}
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
