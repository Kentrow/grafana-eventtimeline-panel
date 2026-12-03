import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import {
  DataFrame,
  DataHoverClearEvent,
  DataHoverEvent,
  EventBusSrv,
  FieldColorModeId,
  FieldConfigSource,
  FieldType,
  toDataFrame,
} from '@grafana/data';
import { TimelinePanel } from './TimelinePanel';
import { STARTER_MAPPINGS } from '../module';
import { loadAnnotations, loadFixture } from '../testing/fixtures';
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

/** Twelve log lines 20 s apart from 10:20, too close to be told apart on a 3 h range: they are grouped. */
const burst = () =>
  toDataFrame({
    refId: 'logs',
    fields: [
      { name: 'time', type: FieldType.time, values: Array.from({ length: 12 }, (_, i) => t('10:20') + i * 20_000) },
      { name: 'title', type: FieldType.string, values: Array.from({ length: 12 }, (_, i) => `drop ${i}`) },
      { name: 'lane', type: FieldType.string, values: Array(12).fill('Syslog') },
      {
        name: 'severity',
        type: FieldType.string,
        values: Array.from({ length: 12 }, (_, i) => (i === 7 ? 'critical' : 'warning')),
      },
    ],
  });

const markers = [{ label: 'Start', value: '2026-10-30T10:00:00Z' }];

/** The field config defaults of the plugin: colours of the usual severities. */
const severityColors: FieldConfigSource = {
  defaults: { color: { mode: FieldColorModeId.Fixed, fixedColor: 'text' }, mappings: STARTER_MAPPINGS },
  overrides: [],
};

describe('deltas and crosshair', () => {
  it('gives the delta to the first marker on hover, and publishes the time for the other panels', () => {
    const eventBus = new EventBusSrv();
    const published: unknown[] = [];
    eventBus.subscribe(DataHoverEvent, (e) => published.push(e.payload.point.time));
    render(<TimelinePanel {...props(readme(), { markers }, { eventBus })} />);
    fireEvent.mouseMove(glyph('pipeline #1234'));
    expect(screen.getByTestId('event-tooltip')).toHaveTextContent('From Start+38 min');
    expect(published).toEqual([t('10:38')]);
    const cleared = jest.fn();
    eventBus.subscribe(DataHoverClearEvent, cleared);
    fireEvent.mouseLeave(screen.getByTestId('lanes'));
    expect(cleared).toHaveBeenCalled();
  });

  it('draws the time hovered in another panel as a line, without a card', () => {
    const eventBus = new EventBusSrv();
    render(<TimelinePanel {...props(readme(), {}, { eventBus })} />);
    expect(screen.queryByTestId('crosshair')).toBeNull();
    act(() => eventBus.publish(new DataHoverEvent({ point: { time: t('10:30') } })));
    expect(screen.getByTestId('crosshair')).toBeInTheDocument();
    expect(screen.queryByTestId('event-tooltip')).toBeNull();
    act(() => eventBus.publish(new DataHoverClearEvent()));
    expect(screen.queryByTestId('crosshair')).toBeNull();
  });
});

describe('groups', () => {
  it('groups the dots too close to be told apart, coloured by their highest severity', () => {
    render(<TimelinePanel {...props([burst()], {}, { fieldConfig: severityColors })} />);
    const group = screen.getByTestId('group');
    expect(group).toHaveTextContent('×12');
    expect(screen.queryAllByTestId('event')).toHaveLength(0);
    expect(group.querySelector('rect')).toHaveAttribute('fill', '#F2495C');
  });

  it('sums a group up on hover: count, time covered, severities', () => {
    render(<TimelinePanel {...props([burst()])} />);
    fireEvent.mouseMove(screen.getByTestId('group'));
    const tooltip = screen.getByTestId('group-tooltip');
    expect(tooltip).toHaveTextContent('12 events');
    expect(tooltip).toHaveTextContent('3 min 40 s');
    expect(tooltip).toHaveTextContent('warning11');
    expect(tooltip).toHaveTextContent('critical1');
  });

  it('lists the events of a group in the detail drawer on click, each one opening its own card', () => {
    render(<TimelinePanel {...props([burst()])} />);
    fireEvent.click(screen.getByTestId('group'));
    const drawer = screen.getByTestId('detail-drawer');
    expect(within(drawer).getAllByRole('button', { name: /^drop / })).toHaveLength(12);
    fireEvent.click(within(drawer).getByRole('button', { name: /^drop 7/ }));
    expect(screen.getByTestId('detail-drawer')).toHaveTextContent('critical');
  });
});

describe('detail drawer', () => {
  it('opens the card of an event without links on click, and closes on Escape', () => {
    render(<TimelinePanel {...props(readme())} />);
    fireEvent.click(glyph('pipeline #1234'));
    const drawer = screen.getByTestId('detail-drawer');
    expect(drawer).toHaveTextContent('pipeline #1234');
    expect(drawer).toHaveTextContent('3 min');
    fireEvent.keyDown(drawer, { key: 'Escape' });
    expect(screen.queryByTestId('detail-drawer')).toBeNull();
  });

  it('closes with its button', () => {
    render(<TimelinePanel {...props(readme())} />);
    fireEvent.click(glyph('pipeline #1234'));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByTestId('detail-drawer')).toBeNull();
  });
});

describe('legend', () => {
  it('lists the severities and types, and hides the events of one on click', () => {
    render(<TimelinePanel {...props(readme())} />);
    const legend = screen.getByTestId('legend');
    expect(within(legend).getByRole('button', { name: /warning/ })).toBeInTheDocument();
    expect(within(legend).getByRole('button', { name: /Deploy/ })).toBeInTheDocument();
    const before = screen.getAllByTestId('event').length;
    fireEvent.click(within(legend).getByRole('button', { name: /Deploy/ }));
    expect(screen.getAllByTestId('event')).toHaveLength(before - 3);
    expect(within(legend).getByRole('button', { name: /Deploy/ })).toHaveAttribute('aria-pressed', 'false');
  });

  it('is not drawn when switched off', () => {
    render(<TimelinePanel {...props(readme(), { showLegend: false })} />);
    expect(screen.queryByTestId('legend')).toBeNull();
  });
});

describe('lanes and keyboard', () => {
  it('collapses a lane to one row on a click of its label, and expands it again', () => {
    const overlapping = toDataFrame({
      refId: 'A',
      fields: [
        { name: 'time', type: FieldType.time, values: [t('10:00'), t('10:10')] },
        { name: 'timeEnd', type: FieldType.time, values: [t('10:30'), t('10:40')] },
        { name: 'lane', type: FieldType.string, values: ['Alerts', 'Alerts'] },
      ],
    });
    render(<TimelinePanel {...props([overlapping])} />);
    const ys = () => screen.getAllByTestId('event').map((g) => g.querySelector('rect')!.getAttribute('y'));
    expect(new Set(ys()).size).toBe(2);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Alerts' }));
    expect(new Set(ys()).size).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Expand Alerts' }));
    expect(new Set(ys()).size).toBe(2);
  });

  it('lets the events be reached with the keyboard, in time order, Enter acting as a click', () => {
    render(<TimelinePanel {...props(readme())} />);
    const events = screen.getAllByTestId('event');
    expect(events.every((e) => e.getAttribute('tabindex') === '0')).toBe(true);
    expect(events.map((e) => e.getAttribute('aria-label')!.split(',')[0])[0]).toBe(
      'Scheduled backup of the running configuration'
    );
    fireEvent.keyDown(glyph('pipeline #1234'), { key: 'Enter' });
    expect(screen.getByTestId('detail-drawer')).toHaveTextContent('pipeline #1234');
  });
});

describe('density and icons', () => {
  it('writes the title and the delta right of a dot in the detailed mode', () => {
    render(<TimelinePanel {...props(readme(), { density: 'detailed', markers })} />);
    expect(glyph('Compliance pipeline restored the QoS profile')).toHaveTextContent('+41 min');
  });

  it('keeps the compact mode in a panel narrower than 500 px', () => {
    render(<TimelinePanel {...props(readme(), { density: 'detailed' }, { width: 480 })} />);
    expect(glyph('Compliance pipeline restored the QoS profile').querySelector('text')).toBeNull();
  });

  it('draws the icon of the type of an event', () => {
    render(<TimelinePanel {...props(readme())} />);
    expect(glyph('Manual change: QoS profile of ge-0/0/1 set to test-lab')).toHaveAttribute('data-icon', 'cog');
  });
});

describe('overflow', () => {
  it('writes no title in the bars beyond the rows of a lane, drawn over the last one', () => {
    const crowded = toDataFrame({
      refId: 'A',
      fields: [
        { name: 'time', type: FieldType.time, values: [t('10:00'), t('10:05'), t('10:10')] },
        { name: 'timeEnd', type: FieldType.time, values: [t('11:30'), t('11:30'), t('11:30')] },
        { name: 'title', type: FieldType.string, values: ['First', 'Second', 'Third'] },
      ],
    });
    render(<TimelinePanel {...props([crowded], { maxRowsPerLane: 2 })} />);
    expect(glyph('Second')).toHaveTextContent('Second');
    expect(glyph('Third').querySelector('text')).toBeNull();
  });
});

describe('annotations', () => {
  it('shows the annotations of the dashboard in their lane', () => {
    const data = { ...props(readme()).data, annotations: loadAnnotations('annotations-alerts') };
    render(<TimelinePanel {...props(readme(), {}, { data })} />);
    expect(screen.getAllByTestId('lane-label').map((l) => l.textContent)).toContain('Annotations');
  });
});
