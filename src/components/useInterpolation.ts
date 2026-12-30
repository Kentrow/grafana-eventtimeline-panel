import { useMemo } from 'react';
import { InterpolateFunction } from '@grafana/data';

/**
 * The texts with the dashboard variables replaced, as a function that changes when their values do. Grafana gives the
 * same replaceVariables when a variable changes, so a memo that depends on it keeps the old values: one that depends on
 * this function follows them. The texts are interpolated on each render; another text is returned as it is.
 */
export function useInterpolation(texts: string[], replaceVariables: InterpolateFunction): (text: string) => string {
  const key = JSON.stringify(texts.map((text) => [text, replaceVariables(text)]));
  return useMemo(() => {
    const values = new Map<string, string>(JSON.parse(key));
    return (text: string) => values.get(text) ?? text;
  }, [key]);
}
