import { glyphBoxes, labelRooms } from './geometry';
import { assignLanes, stackLanes } from './lanes';
import { timeScale } from './scale';

const t = (hhmm: string) => Date.parse(`2026-10-30T${hhmm}:00Z`);

describe('glyphBoxes', () => {
  const events = [
    { index: 0, lane: 'A', time: t('10:00'), timeEnd: t('10:30') },
    { index: 1, lane: 'A', time: t('10:10') },
    { index: 2, lane: 'B', time: t('10:00'), timeEnd: t('10:00') + 1000 },
  ];
  const lanes = assignLanes(events, { lanes: [], showEmptyLanes: false, maxRowsPerLane: 4 });
  const { tops } = stackLanes(lanes, 20);
  const boxes = glyphBoxes(lanes, tops, timeScale({ from: t('10:00'), to: t('11:00') }, 100, 700), 20, 3);

  it('draws an interval from its start to its end, on its row, 70 % of the row high', () => {
    expect(boxes[0]).toEqual({ x: 100, y: 3, w: 300, h: 14, point: false });
  });

  it('centres an instant event on its time, on its row', () => {
    expect(boxes[1]).toEqual({ x: 200 - 7, y: 23, w: 14, h: 14, point: true });
  });

  it('gives a short interval a width of 4 px, in the next lane', () => {
    expect(boxes[2]).toMatchObject({ x: 100, y: 43, w: 4, point: false });
  });
});

describe('labelRooms', () => {
  it('gives each dot the room up to the next glyph of its row, or to the end of the plot', () => {
    const boxes = [
      { x: 93, y: 3, w: 14, h: 14, point: true },
      { x: 150, y: 3, w: 20, h: 14, point: false },
      { x: 300, y: 3, w: 14, h: 14, point: true },
      { x: 100, y: 23, w: 14, h: 14, point: true },
    ];
    expect(labelRooms(boxes, 700)).toEqual([150 - 107, 0, 700 - 314, 700 - 114]);
  });
});
