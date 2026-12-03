import { toEpochMs } from './fields';
import { MarkerOption, NormalizeWarning } from '../types';

export interface ResolvedMarker {
  label: string;
  time: number;
  color?: string;
}

/**
 * Times of the markers, their value and label read through the dashboard variables. A marker whose value is empty,
 * such as an unset variable, is left out silently; one whose value is not a time, with a warning.
 */
export function resolveMarkers(
  markers: MarkerOption[],
  replaceVariables: (text: string) => string
): { markers: ResolvedMarker[]; warnings: NormalizeWarning[] } {
  const resolved: ResolvedMarker[] = [];
  const warnings: NormalizeWarning[] = [];
  for (const marker of markers) {
    const value = replaceVariables(marker.value ?? '').trim();
    const label = replaceVariables(marker.label ?? '');
    if (!value || /^\$\{?\w+\}?$/.test(value)) {
      continue;
    }
    const time = toEpochMs(value);
    if (time === undefined) {
      warnings.push({ message: `Marker ${label}: "${value}" is not a time.` });
      continue;
    }
    resolved.push(marker.color ? { label, time, color: marker.color } : { label, time });
  }
  return { markers: resolved, warnings };
}
