import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import {
  DataFrame,
  DataLink,
  FieldColorModeId,
  FieldConfigSource,
  FieldType,
  MappingType,
  toDataFrame,
} from '@grafana/data';
import { TimelinePanel } from './TimelinePanel';
import { timeScale } from '../layout/scale';
import { loadFixture } from '../testing/fixtures';
import { panelProps, timeRangeOf } from '../testing/panel';
import { EventTimelineOptions } from '../types';

const t = (hhmm: string) => Date.parse(`2026-10-30T${hhmm}:00Z`);
const RANGE = timeRangeOf('2026-10-30T09:00:00Z', '2026-10-30T12:00:00Z');

const props = (
  series: DataFrame[],
  options: Partial<EventTimelineOptions> = {},
  extra: Parameters<typeof panelProps>[3] = {},
  variables: Record<string, string[]> = {}
) => panelProps(series, options, variables, { timeRange: RANGE, ...extra });

const readme = () => [...loadFixture('config-changes'), ...loadFixture('deployments')];
const glyph = (title: string) => screen.getByRole('img', { name: new RegExp(`^${title},`) });

/** The scale of the drawn panel, from the bounds of its plot. */
const plotScale = () => {
  const lanes = screen.getByTestId('lanes');
  return timeScale({ from: t('09:00'), to: t('12:00') }, Number(lanes.dataset.x0), Number(lanes.dataset.x1));
};

/** Gives every field of a frame these data links, as the field config defaults do. */
const withLinks = (frame: DataFrame, links: DataLink[]): DataFrame => ({
  ...frame,
  fields: frame.fields.map((f) => ({ ...f, config: { ...f.config, links } })),
});

describe('TimelinePanel', () => {
  it('says so when there is no event, without error', () => {
    render(<TimelinePanel {...props([])} />);
    expect(screen.getByText('No events in this time range')).toBeInTheDocument();
  });

  it('draws 8 lanes of 200 events, each lane with its label', () => {
    const frame = toDataFrame({
      refId: 'A',
      fields: [
        { name: 'time', type: FieldType.time, values: Array.from({ length: 200 }, (_, i) => t('09:05') + i * 45_000) },
        { name: 'lane', type: FieldType.string, values: Array.from({ length: 200 }, (_, i) => `Lane ${i % 8}`) },
        { name: 'title', type: FieldType.string, values: Array.from({ length: 200 }, (_, i) => `Event ${i}`) },
      ],
    });
    render(<TimelinePanel {...props([frame])} />);
    expect(screen.getAllByTestId('lane-label').map((l) => l.textContent)).toEqual(
      Array.from({ length: 8 }, (_, i) => `Lane ${i}`)
    );
    expect(screen.getAllByTestId('event')).toHaveLength(200);
  });

  it('draws instant events as dots and intervals as bars, cut ends open', () => {
    render(
      <TimelinePanel
        {...props(readme(), {}, { timeRange: timeRangeOf('2026-10-30T09:32:00Z', '2026-10-30T12:00:00Z') })}
      />
    );
    expect(glyph('Manual change: QoS profile of ge-0/0/1 set to test-lab').querySelector('circle')).not.toBeNull();
    expect(glyph('pipeline #1234').querySelector('rect')).not.toBeNull();
    expect(glyph('pipeline #1231')).toHaveAttribute('data-open', 'start');
    expect(glyph('pipeline #1234')).not.toHaveAttribute('data-open');
  });

  it('colours the events from the field config of their severity', () => {
    const fieldConfig: FieldConfigSource = {
      defaults: {
        color: { mode: FieldColorModeId.Fixed, fixedColor: '#0000ff' },
        mappings: [{ type: MappingType.ValueToText, options: { warning: { color: '#ff8800', index: 0 } } }],
      },
      overrides: [],
    };
    render(<TimelinePanel {...props(readme(), {}, { fieldConfig })} />);
    expect(glyph('Manual change: QoS profile of ge-0/0/1 set to test-lab').querySelector('circle')).toHaveAttribute(
      'fill',
      '#ff8800'
    );
    expect(glyph('pipeline #1234').querySelector('rect')).toHaveAttribute('stroke', '#0000ff');
  });

  it('shows the event card on hover: title, lane, times and duration, severity and labels', () => {
    render(<TimelinePanel {...props(readme())} />);
    fireEvent.mouseMove(glyph('pipeline #1234'));
    const tooltip = screen.getByTestId('event-tooltip');
    expect(tooltip).toHaveTextContent('pipeline #1234');
    expect(tooltip).toHaveTextContent('Deploy');
    expect(tooltip).toHaveTextContent('10:38:00');
    expect(tooltip).toHaveTextContent('10:41:00');
    expect(tooltip).toHaveTextContent('3 min');
    expect(tooltip).toHaveTextContent('info');
    fireEvent.mouseMove(glyph('Manual change: QoS profile of ge-0/0/1 set to test-lab'));
    expect(screen.getByTestId('event-tooltip')).toHaveTextContent('jdupont');
    fireEvent.mouseLeave(screen.getByTestId('lanes'));
    expect(screen.queryByTestId('event-tooltip')).toBeNull();
  });

  it('lists the data links of an event in a menu when it has several', () => {
    const [config, deploys] = readme();
    const links = [
      { title: 'Oxidized', url: 'https://oxidized.example.net/' },
      { title: 'LibreNMS', url: 'https://librenms.example.net/' },
    ];
    render(<TimelinePanel {...props([withLinks(config, links), deploys])} />);
    fireEvent.click(glyph('Manual change: QoS profile of ge-0/0/1 set to test-lab'));
    expect(screen.getByRole('menuitem', { name: 'Oxidized' })).toHaveAttribute('href', 'https://oxidized.example.net/');
    expect(screen.getByRole('menuitem', { name: 'LibreNMS' })).toBeInTheDocument();
  });

  it('follows the only data link of an event', () => {
    const open = jest.spyOn(window, 'open').mockImplementation(() => null);
    const [config, deploys] = readme();
    const links = [{ title: 'Oxidized', url: 'https://oxidized.example.net/', targetBlank: true }];
    render(<TimelinePanel {...props([withLinks(config, links), deploys])} />);
    fireEvent.click(glyph('Manual change: QoS profile of ge-0/0/1 set to test-lab'));
    expect(open).toHaveBeenCalledWith('https://oxidized.example.net/', '_blank', 'noopener,noreferrer');
    expect(screen.queryByRole('menu')).toBeNull();
    open.mockRestore();
  });

  it('zooms the dashboard on the range selected with the pointer', () => {
    const onChangeTimeRange = jest.fn();
    render(<TimelinePanel {...props(readme(), {}, { onChangeTimeRange })} />);
    const scale = plotScale();
    const lanes = screen.getByTestId('lanes');
    const [x1, x2] = [scale.toPx(t('10:00')), scale.toPx(t('10:30'))];
    fireEvent.mouseDown(lanes, { clientX: x1, button: 0 });
    fireEvent.mouseMove(lanes, { clientX: x2 });
    expect(screen.getByTestId('selection')).toBeInTheDocument();
    fireEvent.mouseUp(window, { clientX: x2 });
    expect(onChangeTimeRange).toHaveBeenCalledTimes(1);
    const { from, to } = onChangeTimeRange.mock.calls[0][0];
    expect(Math.abs(from - t('10:00'))).toBeLessThan(60_000);
    expect(Math.abs(to - t('10:30'))).toBeLessThan(60_000);
    expect(screen.queryByTestId('selection')).toBeNull();
  });

  it('treats a press without move as a click, not a selection', () => {
    const onChangeTimeRange = jest.fn();
    render(<TimelinePanel {...props(readme(), {}, { onChangeTimeRange })} />);
    const lanes = screen.getByTestId('lanes');
    fireEvent.mouseDown(lanes, { clientX: 500, button: 0 });
    fireEvent.mouseUp(window, { clientX: 501 });
    expect(onChangeTimeRange).not.toHaveBeenCalled();
  });

  it('zooms on an interval, with a tenth of its duration on each side, on a double click', () => {
    const onChangeTimeRange = jest.fn();
    render(<TimelinePanel {...props(readme(), {}, { onChangeTimeRange })} />);
    fireEvent.doubleClick(glyph('pipeline #1234'));
    expect(onChangeTimeRange).toHaveBeenCalledWith({ from: t('10:38') - 18_000, to: t('10:41') + 18_000 });
  });

  it('draws the markers of the time range, from a time or a dashboard variable', () => {
    const markers = [
      { label: 'Start', value: '${incident_start}', color: 'red' },
      { label: 'Fixed', value: '2026-10-30T10:41:00Z' },
      { label: 'Before', value: '2026-10-29T10:00:00Z' },
    ];
    render(<TimelinePanel {...props(readme(), { markers }, {}, { incident_start: ['2026-10-30T10:00:00Z'] })} />);
    expect(screen.getAllByTestId('marker').map((m) => m.textContent)).toEqual(['Start', 'Fixed']);
  });

  it('puts the lanes of the options first, with their label', () => {
    const lanes = [{ name: 'Deploy', label: 'Deployments ($site)' }];
    render(<TimelinePanel {...props(readme(), { lanes }, {}, { site: ['marseille'] })} />);
    expect(screen.getAllByTestId('lane-label').map((l) => l.textContent)).toEqual([
      'Deployments (marseille)',
      'Config',
    ]);
  });

  it('draws the intervals of a series, titled from its labels and the dashboard variables', () => {
    const times = Array.from({ length: 10 }, (_, i) => t('10:00') + i * 15_000);
    const frame = toDataFrame({
      refId: 'P',
      fields: [
        { name: 'Time', type: FieldType.time, values: times },
        {
          name: 'Value',
          type: FieldType.number,
          values: [1, 1, 1, 1, null, null, null, null, 1, 1],
          labels: { alertname: 'LinkDown', instance: 'sw-01', severity: 'warning' },
        },
      ],
    });
    const queries = { P: { mode: 'series' as const, series: { titleTemplate: '${alertname} at $site' } } };
    render(<TimelinePanel {...props([frame], { queries }, {}, { site: ['marseille'] })} />);
    expect(screen.getAllByRole('img', { name: /^LinkDown at marseille,/ })).toHaveLength(2);
  });

  it('draws with options of a wrong shape, saved by another version or edited by hand', () => {
    const broken = {
      lanes: 'Config',
      markers: {},
      rowHeight: 'tall',
      queries: 3,
    } as unknown as Partial<EventTimelineOptions>;
    render(<TimelinePanel {...props(readme(), broken)} />);
    expect(screen.getAllByTestId('lane-label').length).toBeGreaterThan(0);
  });

  it('stays readable in a panel of 400 by 250 px', () => {
    render(<TimelinePanel {...props(readme(), {}, { width: 400, height: 250 })} />);
    expect(screen.getAllByTestId('event').length).toBeGreaterThan(0);
    expect(Number(screen.getByTestId('lanes').dataset.x0)).toBeLessThanOrEqual(400 * 0.3 + 8);
  });

  it('shows the data warnings in a corner', () => {
    render(<TimelinePanel {...props(readme())} />);
    expect(within(screen.getByTestId('warnings')).getByText('1')).toBeInTheDocument();
  });
});
