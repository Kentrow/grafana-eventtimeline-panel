import {
  DataFrame,
  DisplayProcessor,
  Field,
  FieldConfigSource,
  FieldType,
  getDisplayProcessor,
  GrafanaTheme2,
} from '@grafana/data';
import { NormalizedEvent } from '../types';

/**
 * Colour of each event, from the standard field config only: the colour the data gives (that of an annotation),
 * else the display of its severity field, with its mappings, thresholds and overrides, else the field config defaults
 * applied to its severity, such as the level of a log line or the state of an alert annotation.
 */
export function eventColors(
  events: NormalizedEvent[],
  series: DataFrame[],
  fieldConfig: FieldConfigSource,
  theme: GrafanaTheme2
): string[] {
  const fallback = getDisplayProcessor({
    field: { type: FieldType.string, config: fieldConfig.defaults },
    theme,
  });
  const processors = new Map<Field, DisplayProcessor>();
  const processorOf = (field: Field) => {
    let processor = processors.get(field);
    if (!processor) {
      processor =
        field.display ??
        getDisplayProcessor({ field: { ...field, config: { ...fieldConfig.defaults, ...field.config } }, theme });
      processors.set(field, processor);
    }
    return processor;
  };
  return events.map((event) => {
    if (event.color) {
      return theme.visualization.getColorByName(event.color);
    }
    const { frameIndex, rowIndex, annotation } = event.sourceRef;
    const field =
      event.severityField && !annotation
        ? series[frameIndex]?.fields.find((f) => f.name === event.severityField)
        : undefined;
    const display = field ? processorOf(field)(field.values[rowIndex]) : fallback(event.severity ?? null);
    return display.color ?? theme.visualization.getColorByName(fieldConfig.defaults.color?.fixedColor ?? 'text');
  });
}
