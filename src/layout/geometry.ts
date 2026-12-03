import { LaneLayout } from './lanes';
import { TimeScale } from './scale';

/** Box of the glyph of an event, in px of the lanes drawing. */
export interface GlyphBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** An instant event, drawn as a dot of diameter h. */
  point: boolean;
}

/** Height of a glyph, as a share of the row height. */
export const GLYPH_SHARE = 0.7;
/** Narrowest bar, in px. */
export const MIN_BAR_WIDTH = 4;

interface Placed {
  index: number;
  time: number;
  timeEnd?: number;
}

/** Box of each event, by its index among `count` events: dots centred on their time, bars from start to end. */
export function glyphBoxes(
  lanes: Array<LaneLayout<Placed>>,
  tops: number[],
  scale: TimeScale,
  rowHeight: number,
  count: number
): GlyphBox[] {
  const boxes: GlyphBox[] = new Array(count);
  const h = rowHeight * GLYPH_SHARE;
  lanes.forEach((lane, l) => {
    for (const { event, row } of lane.items) {
      const y = tops[l] + row * rowHeight + (rowHeight - h) / 2;
      const x = scale.toPx(event.time);
      boxes[event.index] =
        event.timeEnd === undefined
          ? { x: x - h / 2, y, w: h, h, point: true }
          : { x, y, w: Math.max(scale.toPx(event.timeEnd) - x, MIN_BAR_WIDTH), h, point: false };
    }
  });
  return boxes;
}
