# Changelog

## 1.0.4 (2026-12-30)

- The card and the drawer stay on their event when the data is refreshed, instead of showing the event that took its
  place in the list; the drawer closes when its event is gone, and the panel no longer breaks when the list gets
  shorter. The keyboard focus stays on its event too.
- The markers, the deltas, the labels of the lanes and the titles of the series follow a change of a dashboard
  variable, without a reload of the page.
- A double click on a bar with one data link zooms on the bar without following the link; a single click follows it
  after the delay of a double click.

## 1.0.3 (2026-12-03)

- A comment of the test helpers no longer names the query endpoint of Grafana, which the catalog checks took for a
  direct call. No change to the panel.

## 1.0.2 (2026-12-03)

- Release built with the attestation of its build provenance.

## 1.0.1 (2026-12-03)

- The final logo.
- The catalog page states the requirements: Grafana 12.4 or later, any data source, nothing else to install.

## 1.0.0 (2026-12-03)

- Catalog page: quick start, data contract, modes of a query, colours, lanes and markers, interactions, options,
  recipes for Prometheus, Loki, SQL, GitLab, GLPI and ServiceNow, annotations and markers from variables, and
  troubleshooting. Screenshots and a logo.
- Options saved by an older version are brought to the current shape, and options of a wrong shape, edited by hand in
  the panel JSON, fall back to their defaults instead of breaking the panel.
- Thousands of events are drawn faster: 5000 in less than 400 ms, the time of each one written without the time zone
  library, and the contrast of each colour computed once.
- Bars beyond the rows of a full lane, drawn over its last row, no longer write their title over the others.
- Performance budgets and memory over 100 refreshes measured in automated tests; visual tests of both themes.

## 0.3.0 (2026-12-03)

- Dots too close to be told apart are grouped into one, with their count and the colour of their highest severity; it
  sums them up on hover, and lists them on click.
- Detail drawer, sliding from the right of the panel: the card of an event without data links, with its links
  otherwise, or the events of a group, each one opening its own links or card. Escape closes it.
- Legend of the severities and types met, with their counts; a click hides or shows their events.
- Deltas to the first marker, such as `+6 min`, on hover and in the detailed mode.
- Detailed density: titles right of the dots, and deltas, when there is room; compact below 500 px of width.
- Icon of each type of event, from the Grafana icon set: bells for alerts, rockets for deployments, cogs for
  configuration changes, and more in the **Icons** option.
- Shared crosshair: the time of the hovered event is shown by the other panels of the dashboard, and the time hovered
  in them is drawn as a line.
- The annotations of the dashboard reach the panel, for the Annotations lane.
- A click on the label of a lane collapses it to one row, or expands it.
- Keyboard: events and groups are reached with Tab in time order; Enter acts as a click, Escape closes the drawer.

## 0.2.0 (2026-12-03)

- Series mode: numeric series turned into intervals, such as Prometheus `ALERTS`, a 0/1 recording rule, or a metric
  above a threshold, without State timeline. Presence, binary and threshold detections, detected automatically; a gap
  tolerance so that a missed scrape does not cut an interval; intervals active at the edges of the time range drawn
  open; a title template of the labels; the colour of the `severity` label.
- Options of the series mode for each query in **Data > Queries**.
- The data links of a series event read its labels, as `${__field.labels.instance}`.
- The card of an event is no longer cut by the edges of the panel, and keeps its width near the right edge.
- README recipes for Prometheus alerts, a saturation and a link state.
- Development stack with Prometheus, a fake SNMP exporter and alert rules, and a live dashboard of the Prometheus
  recipes.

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
