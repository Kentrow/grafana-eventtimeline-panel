import { timeScale, timeTicks } from './scale';

const t = (hhmm: string, day = '30') => Date.parse(`2026-10-${day}T${hhmm}:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');

describe('timeScale', () => {
  const scale = timeScale({ from: t('10:00'), to: t('11:00') }, 100, 700);

  it('places the time range between two abscissas', () => {
    expect(scale.toPx(t('10:00'))).toBe(100);
    expect(scale.toPx(t('10:30'))).toBe(400);
    expect(scale.toPx(t('11:00'))).toBe(700);
  });

  it('gives the time of an abscissa, kept within the range', () => {
    expect(scale.toTime(400)).toBe(t('10:30'));
    expect(scale.toTime(0)).toBe(t('10:00'));
    expect(scale.toTime(900)).toBe(t('11:00'));
  });

  it('does not divide by zero for an empty range or width', () => {
    const empty = timeScale({ from: t('10:00'), to: t('10:00') }, 0, 0);
    expect(Number.isFinite(empty.toPx(t('10:00')))).toBe(true);
    expect(Number.isFinite(empty.toTime(0))).toBe(true);
  });
});

describe('timeTicks', () => {
  it('spaces the ticks of an hour on 1000 px by 5 minutes, labelled with minutes', () => {
    const ticks = timeTicks({ from: t('10:00'), to: t('11:00') }, 1000);
    expect(ticks.unit).toBe('minute');
    expect(ticks.values.map(iso).slice(0, 3)).toEqual(['2026-10-30 10:00', '2026-10-30 10:05', '2026-10-30 10:10']);
    expect(ticks.values).toHaveLength(13);
  });

  it('keeps the ticks at least 80 px apart', () => {
    const ticks = timeTicks({ from: t('10:00'), to: t('11:00') }, 400);
    expect((ticks.values[1] - ticks.values[0]) * (400 / 3_600_000)).toBeGreaterThanOrEqual(80);
  });

  it('starts at the first round time of the range', () => {
    expect(iso(timeTicks({ from: t('10:03'), to: t('11:00') }, 1000).values[0])).toBe('2026-10-30 10:05');
  });

  it('labels hours with their date when the range spans several days', () => {
    const ticks = timeTicks({ from: t('00:00', '29'), to: t('00:00', '31') }, 1200);
    expect(ticks.unit).toBe('hour');
    expect(ticks.values.map(iso).slice(0, 2)).toEqual(['2026-10-29 00:00', '2026-10-29 06:00']);
  });

  it('labels days for a range of weeks', () => {
    const ticks = timeTicks({ from: Date.parse('2026-10-01T00:00:00Z'), to: Date.parse('2026-10-29T00:00:00Z') }, 1200);
    expect(ticks.unit).toBe('day');
    expect(iso(ticks.values[1] - ticks.values[0] + Date.parse('2026-01-01T00:00:00Z'))).toBe('2026-01-03 00:00');
  });

  it('aligns days on the midnight of the time zone', () => {
    const paris = () => 60;
    const ticks = timeTicks(
      { from: Date.parse('2026-10-01T00:00:00Z'), to: Date.parse('2026-10-15T00:00:00Z') },
      1200,
      paris
    );
    expect(ticks.unit).toBe('day');
    expect(iso(ticks.values[0])).toBe('2026-10-01 23:00');
  });

  it('steps by months for a range of years', () => {
    const ticks = timeTicks({ from: Date.parse('2025-01-01T00:00:00Z'), to: Date.parse('2027-01-01T00:00:00Z') }, 1200);
    expect(ticks.unit).toBe('month');
    expect(ticks.values.map(iso).slice(0, 2)).toEqual(['2025-01-01 00:00', '2025-03-01 00:00']);
  });

  it('gives no tick for an empty range', () => {
    expect(timeTicks({ from: t('10:00'), to: t('10:00') }, 1000).values).toEqual([]);
  });
});
