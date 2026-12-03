import { DataFrame } from '@grafana/data';
import { fieldName, findField, firstLine, hashId, splitTags, toEpochMs, toText } from './fields';
import { AnnotationOptions, NormalizedEvent } from '../types';

export const ANNOTATIONS_LANE = 'Annotations';

/** Columns of an annotation frame that make the event, or that mean nothing in a tooltip. */
const EVENT_COLUMNS = new Set([
  'time',
  'timeend',
  'text',
  'title',
  'tags',
  'color',
  'id',
  'newstate',
  'data',
  'avatarurl',
  'source',
  'isregion',
]);

/**
 * Events of the annotations of the dashboard (`data.annotations` of the panel): manual annotations, and the state
 * history of the Grafana-managed alerts, whose new state is the severity. The colour that Grafana gives an annotation
 * is kept; otherwise the panel colours it from its severity, its new state or its first tag.
 */
export function annotationEvents(
  frames: DataFrame[],
  options: Pick<AnnotationOptions, 'laneByTag'>
): NormalizedEvent[] {
  const events: NormalizedEvent[] = [];
  frames.forEach((frame, frameIndex) => {
    const refId = frame.refId || ANNOTATIONS_LANE;
    const field = (name: string) => findField(frame, name);
    const [time, timeEnd, text, title, tags, color, id, alertId, alertName, newState] = [
      'time',
      'timeEnd',
      'text',
      'title',
      'tags',
      'color',
      'id',
      'alertId',
      'alertName',
      'newState',
    ].map(field);
    const others = frame.fields.filter((f) => !EVENT_COLUMNS.has(f.name.toLowerCase()));
    for (let row = 0; row < frame.length; row++) {
      const start = toEpochMs(time?.values[row]);
      if (start === undefined) {
        continue;
      }
      const rawEnd = toEpochMs(timeEnd?.values[row]);
      const [from, to] = rawEnd !== undefined && rawEnd < start ? [rawEnd, start] : [start, rawEnd];
      const state = toText(newState?.values[row]);
      const isAlert = state !== undefined || Number(alertId?.values[row]) > 0;
      const tagList = splitTags(tags?.values[row]);
      const body = toText(text?.values[row]);
      const rawId = toText(id?.values[row]);
      const labels: Record<string, string> = {};
      others.forEach((f) => {
        const value = toText(f.values[row]);
        if (value !== undefined) {
          labels[fieldName(f)] = value;
        }
      });
      events.push({
        id: rawId !== undefined ? `annotation/${rawId}` : hashId(['annotation', start, body]),
        lane: (options.laneByTag && tagList?.[0]) || ANNOTATIONS_LANE,
        type: isAlert ? 'alert' : 'annotation',
        time: from,
        timeEnd: to === undefined || to === from ? undefined : to,
        title: toText(title?.values[row]) ?? toText(alertName?.values[row]) ?? (body ? firstLine(body) : 'Annotation'),
        text: body,
        color: toText(color?.values[row]),
        severity: state ?? tagList?.[0],
        tags: tagList,
        labels,
        sourceRef: { refId, frameIndex, rowIndex: row, annotation: true },
      });
    }
  });
  return events;
}
