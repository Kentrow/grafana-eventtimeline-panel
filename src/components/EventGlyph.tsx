import React from 'react';
import { IconName } from '@grafana/data';
import { Icon } from '@grafana/ui';
import { GlyphBox } from '../layout/geometry';
import { OpenEnds } from '../types';

interface Props {
  /** Id of the event: what the pointer and the keyboard are on, whatever its place in a refreshed list. */
  id: string;
  box: GlyphBox;
  color: string;
  /** Text written in a bar, or right of a dot in the detailed mode. */
  title: string;
  /** Delta to the first marker, written after the title in the detailed mode. */
  delta?: string;
  /** Accessible name: title, lane and time. */
  label: string;
  open?: OpenEnds;
  /** Ids of the masks that fade the open ends, by kind. */
  masks: Record<OpenEnds, string>;
  /** Colour of a title written in the bar, and of the icon. */
  textColor: string;
  /** Colour of a title written right of a dot. */
  labelColor: string;
  icon?: IconName;
  /** Room right of a dot for its title, in px; none in the compact mode. */
  labelRoom?: number;
  /** Drawn over the last row of a full lane: no title, which would cover those of the others. */
  overflow?: boolean;
}

/** Average width of a character at 12 px, in px: the text is not measured. */
export const CHAR_WIDTH = 6.5;
const TEXT_PADDING = 5;
const ICON_SIZE = 12;

/** Text that fits in a width, cut with an ellipsis; nothing when not even a few characters fit. */
function fit(text: string, width: number): string | undefined {
  const chars = Math.floor(width / CHAR_WIDTH);
  if (chars >= text.length) {
    return text;
  }
  return chars >= 6 ? `${text.slice(0, chars - 1)}…` : undefined;
}

const GlyphIcon = ({ name, x, y, color }: { name: IconName; x: number; y: number; color: string }) => (
  <g transform={`translate(${x}, ${y})`} style={{ color }} pointerEvents="none">
    <Icon name={name} size="xs" />
  </g>
);

/**
 * A dot for an instant event, a bar for an interval, with the icon of its type; the title of a bar inside it when it
 * fits, and of a dot right of it in the detailed mode. Focusable, for the keyboard.
 */
export const EventGlyph = React.memo(
  ({ id, box, color, title, delta, label, open, masks, textColor, labelColor, icon, labelRoom, overflow }: Props) => {
    const { x, y, w, h, point } = box;
    const withIcon = icon && h >= ICON_SIZE + 2;
    if (point) {
      const text =
        !overflow && labelRoom !== undefined && labelRoom > 0 ? fitWithDelta(title, delta, labelRoom - 6) : undefined;
      return (
        <g data-testid="event" data-event={id} data-icon={icon} role="img" aria-label={label} tabIndex={0}>
          <circle cx={x + w / 2} cy={y + h / 2} r={h / 2} fill={color} />
          {withIcon && (
            <GlyphIcon name={icon} x={x + (w - ICON_SIZE) / 2} y={y + (h - ICON_SIZE) / 2} color={textColor} />
          )}
          {text && (
            <text x={x + w + 4} y={y + h / 2} dominantBaseline="central" fontSize={12} fill={labelColor}>
              {text}
            </text>
          )}
        </g>
      );
    }
    const iconRoom = withIcon && w > 24 ? ICON_SIZE + 4 : 0;
    const room = w - 2 * TEXT_PADDING - iconRoom;
    const full = delta ? `${title} · ${delta}` : title;
    const text = overflow
      ? undefined
      : full.length * CHAR_WIDTH <= room
        ? full
        : title.length * CHAR_WIDTH <= room
          ? title
          : undefined;
    return (
      <g
        data-testid="event"
        data-event={id}
        data-open={open}
        data-icon={icon}
        role="img"
        aria-label={label}
        tabIndex={0}
      >
        <rect
          x={x}
          y={y}
          width={w}
          height={h}
          rx={open ? 0 : 3}
          fill={color}
          fillOpacity={0.7}
          stroke={color}
          strokeWidth={1}
          mask={open ? `url(#${masks[open]})` : undefined}
        />
        {iconRoom > 0 && icon && (
          <GlyphIcon name={icon} x={x + TEXT_PADDING} y={y + (h - ICON_SIZE) / 2} color={textColor} />
        )}
        {text && (
          <text x={x + TEXT_PADDING + iconRoom} y={y + h / 2} dominantBaseline="central" fontSize={12} fill={textColor}>
            {text}
          </text>
        )}
      </g>
    );
  }
);
EventGlyph.displayName = 'EventGlyph';

/** Title and delta that fit in a width: the delta is kept whole, the title cut. */
function fitWithDelta(title: string, delta: string | undefined, width: number): string | undefined {
  if (!delta) {
    return fit(title, width);
  }
  const suffix = ` · ${delta}`;
  const head = fit(title, width - suffix.length * CHAR_WIDTH);
  return head ? `${head}${suffix}` : fit(delta, width);
}

interface GroupProps {
  /** Id of the first event of the group. */
  id: string;
  x: number;
  y: number;
  h: number;
  count: number;
  color: string;
  textColor: string;
  label: string;
}

/** Dot of a group of events too close to be told apart, with their count. */
export const GroupGlyph = React.memo(({ id, x, y, h, count, color, textColor, label }: GroupProps) => {
  const text = `×${count}`;
  const w = Math.max(h, text.length * 6 + 8);
  return (
    <g data-testid="group" data-group={id} role="img" aria-label={label} tabIndex={0}>
      <rect x={x - w / 2} y={y} width={w} height={h} rx={h / 2} fill={color} />
      <text x={x} y={y + h / 2} textAnchor="middle" dominantBaseline="central" fontSize={10} fill={textColor}>
        {text}
      </text>
    </g>
  );
});
GroupGlyph.displayName = 'GroupGlyph';

/** Masks that fade the open ends of the bars towards transparent. */
export const OpenEndMasks = ({ masks }: { masks: Record<OpenEnds, string> }) => {
  const stops: Record<OpenEnds, Array<[number, number]>> = {
    start: [
      [0, 0],
      [0.15, 1],
    ],
    end: [
      [0.85, 1],
      [1, 0],
    ],
    both: [
      [0, 0],
      [0.15, 1],
      [0.85, 1],
      [1, 0],
    ],
  };
  return (
    <defs>
      {(Object.keys(stops) as OpenEnds[]).map((kind) => (
        <React.Fragment key={kind}>
          <linearGradient id={`${masks[kind]}-gradient`}>
            {stops[kind].map(([offset, opacity]) => (
              <stop key={offset} offset={offset} stopColor="white" stopOpacity={opacity} />
            ))}
          </linearGradient>
          <mask id={masks[kind]} maskContentUnits="objectBoundingBox">
            <rect width={1} height={1} fill={`url(#${masks[kind]}-gradient)`} />
          </mask>
        </React.Fragment>
      ))}
    </defs>
  );
};
