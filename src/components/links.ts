import React from 'react';
import { DataFrame, Field, getLinksSupplier, InterpolateFunction, LinkModel, locationUtil } from '@grafana/data';
import { locationService } from '@grafana/runtime';
import { NormalizedEvent } from '../types';

const linkKey = (link: { title: string; url?: string; href?: string }) => `${link.title}\n${link.url ?? link.href}`;

interface LinkContext {
  replaceVariables: InterpolateFunction;
  timeZone?: string;
}

/**
 * replaceVariables where ${__from} and ${__to} are the bounds of an interval event instead of the time range of the
 * dashboard; their formats, such as ${__from:date:iso}, get them as scoped variables.
 */
function intervalVariables(replace: InterpolateFunction, from: number, to: number): InterpolateFunction {
  return (text, scopedVars, format) =>
    replace(
      text.replace(/\$\{__from\}|\$__from\b/g, String(from)).replace(/\$\{__to\}|\$__to\b/g, String(to)),
      { ...scopedVars, __from: { text: String(from), value: from }, __to: { text: String(to), value: to } },
      format
    );
}

/**
 * Data links of an event, from the row of its query frame. The links of the field config defaults are on every
 * field: they are taken from the field of the event (the field of a series, whose labels they may read), else the
 * severity field, else the first field that has them, once. Links set on a field by an override are kept too.
 * Annotations have none.
 */
export function eventLinks(event: NormalizedEvent, series: DataFrame[], context: LinkContext): LinkModel[] {
  const { frameIndex, rowIndex, annotation } = event.sourceRef;
  const frame = series[frameIndex];
  if (annotation || !frame) {
    return [];
  }
  const replace =
    event.timeEnd !== undefined
      ? intervalVariables(context.replaceVariables, event.time, event.timeEnd)
      : context.replaceVariables;
  const preferredName = event.sourceRef.field ?? event.severityField;
  const preferred = frame.fields.find((f) => f.name === preferredName);
  const fields: Field[] = preferred ? [preferred, ...frame.fields.filter((f) => f !== preferred)] : frame.fields;
  const links: LinkModel[] = [];
  const seenConfig = new Set<string>();
  const seenLinks = new Set<string>();
  for (const field of fields) {
    const config = field.config.links ?? [];
    if (config.length === 0 || config.every((l) => seenConfig.has(linkKey(l)))) {
      continue;
    }
    const supplier = getLinksSupplier(frame, field, field.state?.scopedVars ?? {}, replace, context.timeZone);
    const resolved = supplier({ valueRowIndex: rowIndex });
    resolved.forEach((link, i) => {
      const fromConfig = config[i];
      if (fromConfig && seenConfig.has(linkKey(fromConfig))) {
        return;
      }
      const key = linkKey(link);
      if (!seenLinks.has(key)) {
        seenLinks.add(key);
        links.push(link);
      }
    });
    config.forEach((l) => seenConfig.add(linkKey(l)));
  }
  return links;
}

/** Follows a link as Grafana does: its own handler, a new tab, the Grafana router, or a plain navigation. */
export function followLink(link: LinkModel, event: React.MouseEvent) {
  if (link.onClick) {
    link.onClick(event);
  } else if (link.target === '_blank') {
    window.open(link.href, '_blank', 'noopener,noreferrer');
  } else {
    const url = locationUtil.stripBaseFromUrl(link.href);
    if (url.startsWith('/')) {
      locationService.push(url);
    } else {
      window.location.assign(link.href);
    }
  }
}
