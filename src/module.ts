import React from 'react';
import {
  FieldColorModeId,
  FieldConfigProperty,
  FieldType,
  availableIconsIndex,
  MappingType,
  PanelPlugin,
  ValueMapping,
} from '@grafana/data';
import { ColorPickerInput, Combobox, Input } from '@grafana/ui';
import { TimelinePanel } from './components/TimelinePanel';
import { ListEditor } from './editor/ListEditor';
import { QueriesEditor } from './editor/QueriesEditor';
import { migrateOptions } from './migrations';
import {
  DEFAULT_OPTIONS,
  EVENT_ROLES,
  EventRole,
  EventTimelineOptions,
  IconOption,
  LaneOption,
  MarkerOption,
} from './types';

const ICONS = Object.keys(availableIconsIndex)
  .sort()
  .map((name) => ({ value: name, label: name }));

const DATA = ['Data'];
const LANES = ['Lanes'];
const APPEARANCE = ['Appearance'];
const MARKERS = ['Markers'];
const ANNOTATIONS = ['Annotations'];
const LIMITS = ['Limits'];

/** Colours of the usual severities, alert states and log levels; anything else gets the fixed colour. */
const SEVERITY_COLORS: Record<string, string> = {
  critical: 'red',
  error: 'red',
  firing: 'red',
  Alerting: 'red',
  warning: 'orange',
  warn: 'orange',
  Pending: 'orange',
  info: 'blue',
  resolved: 'green',
  ok: 'green',
  Normal: 'green',
};

export const STARTER_MAPPINGS: ValueMapping[] = [
  {
    type: MappingType.ValueToText,
    options: Object.fromEntries(
      Object.entries(SEVERITY_COLORS).map(([value, color], index) => [value, { color, index }])
    ),
  },
];

const ROLE_HELP: Record<EventRole, [string, string]> = {
  time: ['Start', 'Start of the event. Default: the first time field, or a column named time.'],
  timeEnd: [
    'End',
    'End of an interval; none for an instant event. Default: timeEnd, time_end, end, endTime or the second time field.',
  ],
  title: ['Title', 'Default: a title column, else the first text column without another role.'],
  text: ['Text', 'Detail shown on hover. Default: text, message, description or line.'],
  lane: ['Lane', 'Default: lane, source or category, else the lane of the query.'],
  type: ['Type', 'Family of the event. Default: type, kind or event_type, else the lane.'],
  severity: [
    'Severity',
    'Colours the event with the value mappings and thresholds. Default: severity, level, status, state or priority.',
  ],
  id: ['Id', 'Rows of the same id are merged. Default: id, uid, fingerprint or alertId.'],
  tags: ['Tags', 'Comma-separated. Default: tags.'],
};

export const plugin = new PanelPlugin<EventTimelineOptions>(TimelinePanel)
  // Grafana gives the annotations of the dashboard only to the panels that ask for them.
  .setDataSupport({ annotations: true, alertStates: false })
  .setMigrationHandler(migrateOptions)
  // The colour of an event comes from the field config of its severity: colour scheme, value mappings, thresholds.
  .useFieldConfig({
    disableStandardOptions: [
      FieldConfigProperty.Unit,
      FieldConfigProperty.Decimals,
      FieldConfigProperty.Min,
      FieldConfigProperty.Max,
      FieldConfigProperty.FieldMinMax,
      FieldConfigProperty.NoValue,
      FieldConfigProperty.Actions,
    ],
    standardOptions: {
      [FieldConfigProperty.Color]: {
        settings: { byValueSupport: true, bySeriesSupport: false, preferThresholdsMode: false },
        defaultValue: { mode: FieldColorModeId.Fixed, fixedColor: 'text' },
      },
      [FieldConfigProperty.Mappings]: { defaultValue: STARTER_MAPPINGS },
    },
  })
  .setPanelOptions((builder) => {
    EVENT_ROLES.forEach((role) => {
      const [name, description] = ROLE_HELP[role];
      builder.addFieldNamePicker({
        path: `fieldMapping.${role}`,
        name,
        description,
        category: DATA,
        settings: {
          filter: role === 'time' || role === 'timeEnd' ? (f) => f.type !== FieldType.boolean : undefined,
          placeholderText: 'Automatic',
        },
      });
    });
    builder
      .addCustomEditor({
        id: 'queries',
        path: 'queries',
        name: 'Queries',
        description: 'How each query becomes events, and its lane.',
        category: DATA,
        editor: QueriesEditor,
        defaultValue: DEFAULT_OPTIONS.queries,
      })
      .addCustomEditor({
        id: 'lanes',
        path: 'lanes',
        name: 'Lane order',
        description: 'Lanes shown first, in this order, with their label and colour; the others follow.',
        category: LANES,
        defaultValue: DEFAULT_OPTIONS.lanes,
        editor: ({ value, onChange }) =>
          React.createElement(ListEditor<LaneOption>, {
            value,
            onChange,
            addLabel: 'Add lane',
            newItem: () => ({ name: '' }),
            renderItem: (lane, update) =>
              React.createElement(
                React.Fragment,
                null,
                React.createElement(Input, {
                  'aria-label': 'Lane name',
                  placeholder: 'Lane',
                  value: lane.name,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => update({ ...lane, name: e.target.value }),
                }),
                React.createElement(Input, {
                  'aria-label': 'Lane label',
                  placeholder: 'Label',
                  value: lane.label ?? '',
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => update({ ...lane, label: e.target.value }),
                }),
                React.createElement(ColorPickerInput, {
                  value: lane.color,
                  placeholder: 'Colour',
                  onChange: (color: string) => update({ ...lane, color }),
                })
              ),
          }),
      })
      .addBooleanSwitch({
        path: 'showEmptyLanes',
        name: 'Show empty lanes',
        description: 'Lanes of the lane order without events in the time range.',
        category: LANES,
        defaultValue: DEFAULT_OPTIONS.showEmptyLanes,
      })
      .addNumberInput({
        path: 'maxRowsPerLane',
        name: 'Rows per lane',
        description: 'Rows for overlapping events; further overlapping events are drawn on the last row.',
        category: LANES,
        defaultValue: DEFAULT_OPTIONS.maxRowsPerLane,
        settings: { min: 1, max: 20, integer: true },
      })
      .addRadio({
        path: 'density',
        name: 'Density',
        description:
          'Detailed: titles right of the dots, and deltas to the first marker. Compact below 500 px of width.',
        category: APPEARANCE,
        defaultValue: DEFAULT_OPTIONS.density,
        settings: {
          options: [
            { value: 'compact', label: 'Compact' },
            { value: 'detailed', label: 'Detailed' },
          ],
        },
      })
      .addNumberInput({
        path: 'rowHeight',
        name: 'Row height',
        category: APPEARANCE,
        defaultValue: DEFAULT_OPTIONS.rowHeight,
        settings: { min: 12, max: 60, integer: true },
      })
      .addNumberInput({
        path: 'clusterPx',
        name: 'Grouping distance',
        description: 'Dots closer than this, in px, are grouped into one with their count. 0 groups nothing.',
        category: APPEARANCE,
        defaultValue: DEFAULT_OPTIONS.clusterPx,
        settings: { min: 0, max: 100, integer: true },
      })
      .addBooleanSwitch({
        path: 'showLegend',
        name: 'Legend',
        description: 'Severities and types of the events; a click hides or shows them.',
        category: APPEARANCE,
        defaultValue: DEFAULT_OPTIONS.showLegend,
      })
      .addCustomEditor({
        id: 'iconMap',
        path: 'iconMap',
        name: 'Icons',
        description: 'Icon of the events of each type, from the Grafana icon set.',
        category: APPEARANCE,
        defaultValue: DEFAULT_OPTIONS.iconMap,
        editor: ({ value, onChange }) =>
          React.createElement(ListEditor<IconOption>, {
            value,
            onChange,
            addLabel: 'Add icon',
            newItem: () => ({ type: '', icon: 'circle' }),
            renderItem: (item, update) =>
              React.createElement(
                React.Fragment,
                null,
                React.createElement(Input, {
                  'aria-label': 'Event type',
                  placeholder: 'Type',
                  value: item.type,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => update({ ...item, type: e.target.value }),
                }),
                React.createElement(Combobox<string>, {
                  'aria-label': 'Icon',
                  options: ICONS,
                  value: item.icon,
                  onChange: (option: { value: string }) => update({ ...item, icon: option.value }),
                })
              ),
          }),
      })
      .addCustomEditor({
        id: 'markers',
        path: 'markers',
        name: 'Markers',
        description:
          'Vertical lines at an ISO time, an epoch in ms, or a dashboard variable such as ${incident_start}.',
        category: MARKERS,
        defaultValue: DEFAULT_OPTIONS.markers,
        editor: ({ value, onChange }) =>
          React.createElement(ListEditor<MarkerOption>, {
            value,
            onChange,
            addLabel: 'Add marker',
            newItem: () => ({ label: '', value: '' }),
            renderItem: (marker, update) =>
              React.createElement(
                React.Fragment,
                null,
                React.createElement(Input, {
                  'aria-label': 'Marker label',
                  placeholder: 'Label',
                  value: marker.label,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => update({ ...marker, label: e.target.value }),
                }),
                React.createElement(Input, {
                  'aria-label': 'Marker time',
                  placeholder: '${incident_start}',
                  value: marker.value,
                  onChange: (e: React.ChangeEvent<HTMLInputElement>) => update({ ...marker, value: e.target.value }),
                }),
                React.createElement(ColorPickerInput, {
                  value: marker.color,
                  placeholder: 'Colour',
                  onChange: (color: string) => update({ ...marker, color }),
                })
              ),
          }),
      })
      .addBooleanSwitch({
        path: 'showDeltas',
        name: 'Deltas',
        description: 'Difference of each event to the first marker, on hover and in the detailed mode.',
        category: MARKERS,
        defaultValue: DEFAULT_OPTIONS.showDeltas,
      })
      .addBooleanSwitch({
        path: 'annotations.enabled',
        name: 'Annotations lane',
        description: 'The annotations of the dashboard, and the state history of the Grafana-managed alerts.',
        category: ANNOTATIONS,
        defaultValue: DEFAULT_OPTIONS.annotations.enabled,
      })
      .addBooleanSwitch({
        path: 'annotations.laneByTag',
        name: 'Lane by tag',
        description: 'The first tag of an annotation is its lane.',
        category: ANNOTATIONS,
        defaultValue: DEFAULT_OPTIONS.annotations.laneByTag,
        showIf: (options) => options.annotations?.enabled !== false,
      })
      .addNumberInput({
        path: 'maxEvents',
        name: 'Max events',
        description: 'Beyond this number, only the latest events are shown.',
        category: LIMITS,
        defaultValue: DEFAULT_OPTIONS.maxEvents,
        settings: { min: 1, integer: true },
      });
  });
