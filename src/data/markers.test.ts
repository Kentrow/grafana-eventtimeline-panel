import { resolveMarkers } from './markers';

const variables: Record<string, string> = { incident_start: '2026-10-30T10:00:00Z', empty: '' };
const replace = (text: string) => text.replace(/\$\{(\w+)\}|\$(\w+)/g, (m, a, b) => variables[a ?? b] ?? m);

describe('resolveMarkers', () => {
  it('reads an ISO time, an epoch in ms and a dashboard variable', () => {
    const markers = resolveMarkers(
      [
        { label: 'Start', value: '${incident_start}', color: 'red' },
        { label: 'Ticket', value: '2026-10-30T10:12:00Z' },
        { label: 'Fixed', value: String(Date.parse('2026-10-30T10:41:00Z')) },
      ],
      replace
    );
    expect(markers.markers).toEqual([
      { label: 'Start', time: Date.parse('2026-10-30T10:00:00Z'), color: 'red' },
      { label: 'Ticket', time: Date.parse('2026-10-30T10:12:00Z') },
      { label: 'Fixed', time: Date.parse('2026-10-30T10:41:00Z') },
    ]);
    expect(markers.warnings).toEqual([]);
  });

  it('replaces the variables of the label too', () => {
    expect(resolveMarkers([{ label: 'From $incident_start', value: '0' }], replace).markers[0].label).toBe(
      'From 2026-10-30T10:00:00Z'
    );
  });

  it('leaves out a marker without a time, silently when its value is empty', () => {
    const { markers, warnings } = resolveMarkers(
      [
        { label: 'Empty', value: '$empty' },
        { label: 'Unset', value: '' },
        { label: 'Wrong', value: 'yesterday' },
      ],
      replace
    );
    expect(markers).toEqual([]);
    expect(warnings).toEqual([{ message: 'Marker Wrong: "yesterday" is not a time.' }]);
  });
});
