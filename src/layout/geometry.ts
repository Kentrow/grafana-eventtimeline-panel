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

/**
 * Room for the title written right of each dot, in px: up to the next glyph of its row, or to the end of the plot `x1`.
 * Bars write their title inside: none.
 */
export function labelRooms(boxes: GlyphBox[], x1: number): number[] {
  const rows = new Map<number, number[]>();
  boxes.forEach((box, index) => {
    const row = rows.get(box.y);
    if (row) {
      row.push(index);
    } else {
      rows.set(box.y, [index]);
    }
  });
  const rooms = new Array<number>(boxes.length).fill(0);
  for (const indexes of rows.values()) {
    indexes.sort((a, b) => boxes[a].x - boxes[b].x);
    indexes.forEach((index, i) => {
      const box = boxes[index];
      if (box.point) {
        const next = indexes[i + 1];
        rooms[index] = Math.max(0, (next === undefined ? x1 : boxes[next].x) - (box.x + box.w));
      }
    });
  }
  return rooms;
}
