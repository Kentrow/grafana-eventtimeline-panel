import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { DataFrame, DataLink, FieldType, InterpolateFunction, toDataFrame } from '@grafana/data';
import { TimelinePanel } from './TimelinePanel';
import { loadFixture } from '../testing/fixtures';
import { dashboardVariables, panelProps, timeRangeOf } from '../testing/panel';
import { EventTimelineOptions } from '../types';

// What the panel keeps across a refresh of its data or a change of a dashboard variable: the card, the drawer and the
// focus stay on the same event, and what is drawn from the variables follows them.

const t = (hhmm: string) => Date.parse(`2026-10-30T${hhmm}:00Z`);
const RANGE = timeRangeOf('2026-10-30T09:00:00Z', '2026-10-30T12:00:00Z');

const props = (
  series: DataFrame[],
  options: Partial<EventTimelineOptions> = {},
  extra: Parameters<typeof panelProps>[3] = {}
) => panelProps(series, options, {}, { timeRange: RANGE, ...extra });

/** Abscissa of the label of the only marker. */
const markerX = () => screen.getByTestId('marker').querySelector('text')!.getAttribute('x');

const glyph = (title: string) => screen.getByRole('img', { name: new RegExp(`^${title},`) });

/** The rows of a frame whose title is not one of `titles`. */
const without = (frame: DataFrame, ...titles: string[]): DataFrame => {
  const title = frame.fields.find((f) => f.name === 'title')!;
  const keep = title.values.flatMap((v, i) => (titles.includes(v) ? [] : [i]));
  return {
    ...frame,
    length: keep.length,
    fields: frame.fields.map((f) => ({ ...f, values: keep.map((i) => f.values[i]) })),
  };
};

const withLinks = (frame: DataFrame, links: DataLink[]): DataFrame => ({
  ...frame,
  fields: frame.fields.map((f) => ({ ...f, config: { ...f.config, links } })),
});

const [config, deploys] = [loadFixture('config-changes')[0], loadFixture('deployments')[0]];
const BACKUP = 'Scheduled backup of the running configuration';

describe('a refresh of the data', () => {
  it('keeps the card of the hovered event on it when the events before it are gone', () => {
    const { rerender } = render(<TimelinePanel {...props([config, deploys])} />);
    fireEvent.mouseMove(glyph('pipeline #1234'));
    rerender(<TimelinePanel {...props([without(config, BACKUP), without(deploys, 'pipeline #1231')])} />);
    expect(screen.getByTestId('event-tooltip')).toHaveTextContent('pipeline #1234');
  });

  it('hides the card of the hovered event when it is gone, without error', () => {
    const { rerender } = render(<TimelinePanel {...props([config, deploys])} />);
    fireEvent.mouseMove(glyph('pipeline #1240'));
    rerender(<TimelinePanel {...props([config, without(deploys, 'pipeline #1240')])} />);
    expect(screen.queryByTestId('event-tooltip')).toBeNull();
    expect(screen.getByTestId('event-timeline')).toBeInTheDocument();
  });

  it('keeps the drawer on its event when the events before it are gone', () => {
    const { rerender } = render(<TimelinePanel {...props([config, deploys])} />);
    fireEvent.click(glyph('pipeline #1234'));
    rerender(<TimelinePanel {...props([without(config, BACKUP), without(deploys, 'pipeline #1231')])} />);
    expect(screen.getByTestId('detail-drawer')).toHaveTextContent('pipeline #1234');
  });

  it('closes the drawer when its event is gone, without error', () => {
    const { rerender } = render(<TimelinePanel {...props([config, deploys])} />);
    fireEvent.click(glyph('pipeline #1240'));
    rerender(<TimelinePanel {...props([config, without(deploys, 'pipeline #1240')])} />);
    expect(screen.queryByTestId('detail-drawer')).toBeNull();
    // Back in the data, it does not open again.
    rerender(<TimelinePanel {...props([config, deploys])} />);
    expect(screen.queryByTestId('detail-drawer')).toBeNull();
  });

  it('keeps the keyboard focus on the focused event', () => {
    const { rerender } = render(<TimelinePanel {...props([config, deploys])} />);
    act(() => glyph('pipeline #1234').focus());
    rerender(<TimelinePanel {...props([without(config, BACKUP), without(deploys, 'pipeline #1231')])} />);
    expect(document.activeElement).toBe(glyph('pipeline #1234'));
  });
});

describe('a change of a dashboard variable', () => {
  // Grafana gives the same replaceVariables when a variable changes: it reads the new values.
  const variables: Record<string, string[]> = {};
  const replaceVariables: InterpolateFunction = (...args) => dashboardVariables(variables)(...args);
  const options: Partial<EventTimelineOptions> = {
    markers: [{ label: 'Start', value: '${incident_start}' }],
    lanes: [{ name: 'Deploy', label: 'Deploy of ${site}' }],
  };

  it('moves the markers and the deltas, and renames the lanes', () => {
    Object.assign(variables, { incident_start: ['2026-10-30T10:00:00Z'], site: ['Marseille'] });
    // The same options and the same function: only the values of the variables change.
    const panel = props([config, deploys], options, { replaceVariables });
    const { rerender } = render(<TimelinePanel {...panel} />);
    fireEvent.mouseMove(glyph('pipeline #1234'));
    expect(screen.getByTestId('event-tooltip')).toHaveTextContent('From Start+38 min');
    const before = markerX();

    Object.assign(variables, { incident_start: ['2026-10-30T10:30:00Z'], site: ['Lyon'] });
    rerender(<TimelinePanel {...panel} renderCounter={1} />);
    expect(markerX()).not.toBe(before);
    expect(screen.getByTestId('event-tooltip')).toHaveTextContent('From Start+8 min');
    expect(screen.getAllByTestId('lane-label').map((l) => l.textContent)).toContain('Deploy of Lyon');
  });

  it('titles the intervals of a series from the new values', () => {
    const frame = toDataFrame({
      refId: 'P',
      fields: [
        { name: 'Time', type: FieldType.time, values: Array.from({ length: 4 }, (_, i) => t('10:00') + i * 15_000) },
        { name: 'Value', type: FieldType.number, values: [1, 1, 1, 1], labels: { alertname: 'LinkDown' } },
      ],
    });
    const queries = { P: { mode: 'series' as const, series: { titleTemplate: '${alertname} at $site' } } };
    Object.assign(variables, { site: ['marseille'] });
    const panel = props([frame], { queries }, { replaceVariables });
    const { rerender } = render(<TimelinePanel {...panel} />);
    expect(glyph('LinkDown at marseille')).toBeInTheDocument();
    Object.assign(variables, { site: ['lyon'] });
    rerender(<TimelinePanel {...panel} renderCounter={1} />);
    expect(glyph('LinkDown at lyon')).toBeInTheDocument();
  });
});

describe('a double click on an interval with one data link', () => {
  const link = [{ title: 'Pipeline', url: 'https://ci.example.net/', targetBlank: true }];

  let open: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers();
    open = jest.spyOn(window, 'open').mockImplementation(() => null);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('zooms on it without following the link', () => {
    const onChangeTimeRange = jest.fn();
    render(<TimelinePanel {...props([config, withLinks(deploys, link)], {}, { onChangeTimeRange })} />);
    const bar = glyph('pipeline #1234');
    fireEvent.click(bar, { detail: 1 });
    fireEvent.click(bar, { detail: 2 });
    fireEvent.doubleClick(bar, { detail: 2 });
    act(() => jest.runAllTimers());
    expect(onChangeTimeRange).toHaveBeenCalledWith({ from: t('10:38') - 18_000, to: t('10:41') + 18_000 });
    expect(open).not.toHaveBeenCalled();
  });

  it('follows the link once on a single click', () => {
    render(<TimelinePanel {...props([config, withLinks(deploys, link)])} />);
    fireEvent.click(glyph('pipeline #1234'), { detail: 1 });
    act(() => jest.runAllTimers());
    expect(open).toHaveBeenCalledTimes(1);
  });
});
