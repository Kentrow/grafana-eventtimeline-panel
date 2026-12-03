import { FieldType, toDataFrame } from '@grafana/data';
import { annotationEvents } from './annotations';
import { loadAnnotations } from '../testing/fixtures';

const t = (hhmm: string) => Date.parse(`2026-10-30T${hhmm}:00Z`);

describe('annotationEvents', () => {
  const frames = loadAnnotations('annotations-alerts');
  const events = annotationEvents(frames, { laneByTag: false });
  const byId = (id: number) => events.find((e) => e.id === `annotation/${id}`)!;

  it('makes each annotation an event of the Annotations lane', () => {
    expect(events).toHaveLength(5);
    expect(new Set(events.map((e) => e.lane))).toEqual(new Set(['Annotations']));
  });

  it('gives the state history of a Grafana-managed alert its new state as severity', () => {
    expect([601, 602, 603].map((id) => byId(id).severity)).toEqual(['Pending', 'Alerting', 'Normal']);
    expect(byId(602)).toMatchObject({
      type: 'alert',
      time: t('10:06'),
      timeEnd: undefined,
      title: 'WanSaturated',
      text: 'WanSaturated {instance=fw-marseille, ifName=ge-0/0/1} - B=0.97',
      labels: expect.objectContaining({ prevState: 'Pending', alertName: 'WanSaturated' }),
    });
  });

  it('draws a region annotation as an interval, its first line as title, its first tag as severity', () => {
    expect(byId(502)).toMatchObject({
      type: 'annotation',
      time: t('10:10'),
      timeEnd: t('10:45'),
      title: 'Incident: calls dropping at Marseille',
      severity: 'incident',
      tags: ['incident'],
    });
  });

  it('keeps the colour that Grafana gives an annotation, and only that one', () => {
    expect(byId(501).color).toBe('#8AB8FF');
    expect(byId(502).color).toBeUndefined();
  });

  it('puts an annotation in the lane of its first tag when asked, or else in Annotations', () => {
    const lanes = annotationEvents(frames, { laneByTag: true }).map((e) => `${e.id}:${e.lane}`);
    expect(lanes).toEqual([
      'annotation/501:maintenance',
      'annotation/502:incident',
      'annotation/601:Annotations',
      'annotation/602:Annotations',
      'annotation/603:Annotations',
    ]);
  });

  it('points each event to its annotation', () => {
    expect(byId(603).sourceRef).toEqual({ refId: 'Annotations', frameIndex: 0, rowIndex: 4, annotation: true });
  });

  it('leaves out the annotations without a time, and reads frames without the optional columns', () => {
    const frame = toDataFrame({
      fields: [
        { name: 'time', type: FieldType.time, values: [t('10:00'), null] },
        { name: 'text', type: FieldType.string, values: ['Deployed\nwith details', 'No time'] },
      ],
    });
    expect(annotationEvents([frame], { laneByTag: false })).toMatchObject([
      { title: 'Deployed', text: 'Deployed\nwith details', type: 'annotation', lane: 'Annotations', labels: {} },
    ]);
  });
});
