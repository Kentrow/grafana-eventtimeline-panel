import { PanelModel } from '@grafana/data';
import { migrateOptions, sanitizeOptions } from './migrations';
import { EventTimelineOptions } from './types';

const panel = (options: unknown, pluginVersion = '0.1.0') =>
  ({
    id: 1,
    type: 'kentrow-eventtimeline-panel',
    options,
    fieldConfig: { defaults: {}, overrides: [] },
    pluginVersion,
  }) as unknown as PanelModel<Partial<EventTimelineOptions>>;

describe('sanitizeOptions', () => {
  it('keeps valid options as they are', () => {
    const options: Partial<EventTimelineOptions> = {
      fieldMapping: { time: 'opened_at', severity: 'priority' },
      queries: {
        A: { mode: 'series', lane: 'Alerts', series: { detection: 'presence', titleTemplate: '${alertname}' } },
      },
      lanes: [{ name: 'Config', label: 'Configuration', color: 'blue', collapsed: true }],
      showEmptyLanes: true,
      maxRowsPerLane: 3,
      rowHeight: 20,
      density: 'detailed',
      clusterPx: 8,
      showLegend: false,
      iconMap: [{ type: 'deploy', icon: 'rocket' }],
      markers: [{ label: 'Start', value: '${incident_start}', color: 'red' }],
      showDeltas: false,
      annotations: { enabled: false, laneByTag: true },
      maxEvents: 1000,
    };
    expect(sanitizeOptions(options)).toEqual(options);
  });

  it('leaves out the options it does not know, and the values of a wrong type', () => {
    expect(
      sanitizeOptions({
        legacy: 'x',
        rowHeight: 'tall',
        density: 'dense',
        showLegend: 'yes',
        maxEvents: -5,
        fieldMapping: { time: 'ts', colour: 'x', title: 3 },
      } as unknown as Partial<EventTimelineOptions>)
    ).toEqual({ fieldMapping: { time: 'ts' } });
  });

  it('reads numbers written as text', () => {
    expect(sanitizeOptions({ rowHeight: '28', clusterPx: '0' } as unknown as Partial<EventTimelineOptions>)).toEqual({
      rowHeight: 28,
      clusterPx: 0,
    });
  });

  it('keeps the valid items of the lists, and reads a lane or a marker given in short', () => {
    expect(
      sanitizeOptions({
        lanes: ['Config', { name: ' Alerts ' }, { label: 'no name' }, 3],
        markers: [{ label: 'Start', value: 1793354400000 }, { label: 'No value' }, 'x'],
        iconMap: [{ type: 'alert', icon: 'bell' }, { type: 'x' }],
      } as unknown as Partial<EventTimelineOptions>)
    ).toEqual({
      lanes: [{ name: 'Config' }, { name: 'Alerts' }],
      markers: [{ label: 'Start', value: '1793354400000' }],
      iconMap: [{ type: 'alert', icon: 'bell' }],
    });
  });

  it('keeps the valid options of each query', () => {
    expect(
      sanitizeOptions({
        queries: {
          A: { mode: 'graph', lane: 3, series: { detection: 'magic', threshold: '0.9', gapTolerance: 2 } },
          B: 'logs',
        },
      } as unknown as Partial<EventTimelineOptions>)
    ).toEqual({ queries: { A: { series: { threshold: 0.9, gapTolerance: 2 } } } });
  });

  it('reads a lane-by-tag given as a tag name, as the first drafts of the specification had it', () => {
    expect(sanitizeOptions({ annotations: { laneByTag: 'team' } } as unknown as Partial<EventTimelineOptions>)).toEqual(
      {
        annotations: { laneByTag: true },
      }
    );
  });

  it('reads anything that is not an object as no option', () => {
    expect(sanitizeOptions(null as unknown as Partial<EventTimelineOptions>)).toEqual({});
  });
});

describe('migrateOptions', () => {
  it('brings the options saved by an older version to the current shape', () => {
    expect(migrateOptions(panel({ lanes: ['Config'], unknown: true }))).toEqual({ lanes: [{ name: 'Config' }] });
  });
});
