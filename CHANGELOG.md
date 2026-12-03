# Changelog

## 0.1.0 (2026-12-03)

- Empty panel that installs and loads in Grafana 12.4 and later.
- Events from tables of any data source, one row per event: columns found by their name, in the conventions of the
  Grafana annotations (`time`, `timeEnd`, `title`, `text`, `lane`, `type`, `severity`, `id`, `tags`), or mapped. An
  end before the start is swapped, rows of the same id are merged, intervals are cut at the time range.
- Loki log lines in logs mode: one event per line, with its level.
- Annotations of the dashboard, including the state history of Grafana-managed alerts, in a lane of their own.
- Timeline drawn in SVG: a time axis in the time zone and date formats of the dashboard, one lane per value, overlapping
  events stacked on rows (4 by default), dots for instant events and bars for intervals, with their title inside when
  it fits and the ends cut by the time range faded.
- Colours from the standard field config of the severity column: value mappings, thresholds and overrides, with
  mappings for the usual severities, alert states and log levels out of the box.
- Card of an event on hover; data links on click, one followed at once, several in a menu, with `${__from}` and
  `${__to}` set to the bounds of an interval; a range selected with the pointer, or an interval double-clicked, zooms
  the dashboard.
- Named markers at a time or a dashboard variable, such as `${incident_start}`.
- Options: column mapping, mode and lane of each query, lane order with labels and colours, rows per lane, row height,
  markers, annotations, maximum number of events. Data warnings in a corner of the panel.
- Demo dashboard Incident story: the saturation of the Marseille WAN link, from TestData.
