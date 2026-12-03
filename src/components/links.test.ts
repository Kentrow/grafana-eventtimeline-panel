import { DataLink, FieldType, toDataFrame } from '@grafana/data';
import { eventLinks } from './links';
import { dashboardVariables } from '../testing/panel';
import { NormalizedEvent } from '../types';

const t = (hhmm: string) => Date.parse(`2026-10-30T${hhmm}:00Z`);

const withLinks = (links: DataLink[]) =>
  toDataFrame({
    refId: 'A',
    fields: [
      { name: 'time', type: FieldType.time, values: [t('10:00')], config: { links } },
      { name: 'title', type: FieldType.string, values: ['Change'], config: { links } },
    ],
  });

const event = (overrides: Partial<NormalizedEvent> = {}): NormalizedEvent => ({
  id: 'e',
  lane: 'L',
  type: 'L',
  time: t('10:00'),
  title: 'Change',
  labels: {},
  sourceRef: { refId: 'A', frameIndex: 0, rowIndex: 0 },
  ...overrides,
});

const context = { replaceVariables: dashboardVariables({ site: ['marseille'] }), timeZone: 'utc' };

describe('eventLinks', () => {
  it('gives the data links of the field config once, though every field has them', () => {
    const frame = withLinks([
      { title: 'Oxidized', url: 'https://oxidized.example.net/$site' },
      { title: 'LibreNMS', url: 'https://librenms.example.net/' },
    ]);
    const links = eventLinks(event(), [frame], context);
    expect(links.map((l) => [l.title, l.href])).toEqual([
      ['Oxidized', 'https://oxidized.example.net/marseille'],
      ['LibreNMS', 'https://librenms.example.net/'],
    ]);
  });

  it('sets ${__from} and ${__to} to the bounds of an interval', () => {
    const frame = withLinks([{ title: 'Explore', url: 'https://grafana.example.net/explore?from=${__from}&to=$__to' }]);
    const [link] = eventLinks(event({ timeEnd: t('10:30') }), [frame], context);
    expect(link.href).toBe(`https://grafana.example.net/explore?from=${t('10:00')}&to=${t('10:30')}`);
  });

  it('gives no link to an event without them, to an annotation, or to a missing frame', () => {
    const plain = toDataFrame({ refId: 'A', fields: [{ name: 'time', type: FieldType.time, values: [t('10:00')] }] });
    const linked = withLinks([{ title: 'x', url: 'https://x' }]);
    expect(eventLinks(event(), [plain], context)).toEqual([]);
    expect(
      eventLinks(event({ sourceRef: { refId: 'A', frameIndex: 0, rowIndex: 0, annotation: true } }), [linked], context)
    ).toEqual([]);
    expect(eventLinks(event({ sourceRef: { refId: 'A', frameIndex: 3, rowIndex: 0 } }), [linked], context)).toEqual([]);
  });
});
