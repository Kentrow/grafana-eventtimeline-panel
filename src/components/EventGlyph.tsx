import React from 'react';
import { GlyphBox } from '../layout/geometry';
import { OpenEnds } from '../types';

interface Props {
  index: number;
  box: GlyphBox;
  color: string;
  title: string;
  /** Accessible name: title, lane and time. */
  label: string;
  open?: OpenEnds;
  /** Ids of the masks that fade the open ends, by kind. */
  masks: Record<OpenEnds, string>;
  /** Colour of a title written in the bar. */
  textColor: string;
}

/** Average width of a character of a bar title at 12 px, in px: the text is not measured. */
const CHAR_WIDTH = 6.5;
const TEXT_PADDING = 5;

/** A dot for an instant event, a bar for an interval, its title inside when it fits. */
export const EventGlyph = React.memo(({ index, box, color, title, label, open, masks, textColor }: Props) => {
  const { x, y, w, h, point } = box;
  return (
    <g data-testid="event" data-event={index} data-open={open} role="img" aria-label={label}>
      {point ? (
        <circle cx={x + w / 2} cy={y + h / 2} r={h / 2} fill={color} />
      ) : (
        <>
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
          {w - 2 * TEXT_PADDING >= title.length * CHAR_WIDTH && (
            <text x={x + TEXT_PADDING} y={y + h / 2} dominantBaseline="central" fontSize={12} fill={textColor}>
              {title}
            </text>
          )}
        </>
      )}
    </g>
  );
});
EventGlyph.displayName = 'EventGlyph';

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
