import { createTheme, FieldColorModeId, FieldConfigSource, FieldType, MappingType, toDataFrame } from '@grafana/data';
import { eventColors } from './colors';
import { NormalizedEvent } from '../types';

const theme = createTheme();
const named = (color: string) => theme.visualization.getColorByName(color);

const fieldConfig: FieldConfigSource = {
  defaults: {
    color: { mode: FieldColorModeId.Fixed, fixedColor: 'blue' },
    mappings: [
      {
        type: MappingType.ValueToText,
        options: { critical: { color: 'red', index: 0 }, warning: { color: 'orange', index: 1 } },
      },
    ],
  },
  overrides: [],
};

const frame = toDataFrame({
  refId: 'A',
  fields: [
    { name: 'time', type: FieldType.time, values: [1, 2] },
    { name: 'level', type: FieldType.string, values: ['critical', 'warning'] },
  ],
});

const event = (overrides: Partial<NormalizedEvent> = {}): NormalizedEvent => ({
  id: 'e',
  lane: 'L',
  type: 'L',
  time: 1,
  title: 'x',
  labels: {},
  sourceRef: { refId: 'A', frameIndex: 0, rowIndex: 0 },
  ...overrides,
});

describe('eventColors', () => {
  it('colours an event by the value mappings of its severity field', () => {
    const events = [
      event({ severity: 'critical', severityField: 'level' }),
      event({ severity: 'warning', severityField: 'level', sourceRef: { refId: 'A', frameIndex: 0, rowIndex: 1 } }),
    ];
    expect(eventColors(events, [frame], fieldConfig, theme)).toEqual([named('red'), named('orange')]);
  });

  it('uses the display processor that Grafana gave the field, with its overrides', () => {
    const processed = {
      ...frame,
      fields: frame.fields.map((f) =>
        f.name === 'level' ? { ...f, display: () => ({ text: 'critical', numeric: NaN, color: '#123456' }) } : f
      ),
    };
    expect(
      eventColors([event({ severity: 'critical', severityField: 'level' })], [processed], fieldConfig, theme)
    ).toEqual(['#123456']);
  });

  it('colours an event without severity field, such as a log line, by the mappings of the panel', () => {
    expect(eventColors([event({ severity: 'warning' })], [], fieldConfig, theme)).toEqual([named('orange')]);
  });

  it('gives the fixed colour to an event without severity or with an unmapped one', () => {
    expect(eventColors([event(), event({ severity: 'info' })], [], fieldConfig, theme)).toEqual([
      named('blue'),
      named('blue'),
    ]);
  });

  it('keeps the colour that the data gives, such as that of an annotation, named or not', () => {
    expect(
      eventColors(
        [event({ color: '#8AB8FF', severity: 'critical' }), event({ color: 'purple' })],
        [],
        fieldConfig,
        theme
      )
    ).toEqual(['#8AB8FF', named('purple')]);
  });
});
