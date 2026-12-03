# Event timeline panel

[![CI](https://github.com/Kentrow/grafana-eventtimeline-panel/actions/workflows/ci.yml/badge.svg)](https://github.com/Kentrow/grafana-eventtimeline-panel/actions/workflows/ci.yml)
[![Grafana](https://img.shields.io/badge/dynamic/json?logo=grafana&label=Grafana&color=F47A20&query=%24.dependencies.grafanaDependency&url=https%3A%2F%2Fraw.githubusercontent.com%2FKentrow%2Fgrafana-eventtimeline-panel%2Fmain%2Fsrc%2Fplugin.json)](https://grafana.com/docs/grafana/latest/)
[![License](https://img.shields.io/github/license/Kentrow/grafana-eventtimeline-panel)](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/LICENSE)

Discrete events, instant or with a duration, on a horizontal time axis, in lanes, with overlapping events stacked: an
incident story, a schedule of jobs, the life of a network site over a week.

![The story of an incident: a configuration change, the alert six minutes later, degraded calls, a ticket and the fix, each in its lane with its delta to the start of the incident](https://raw.githubusercontent.com/Kentrow/grafana-eventtimeline-panel/main/src/img/screenshot-incident.png)

Annotations become unreadable as soon as there are many of them; State timeline assumes a continuous state, one row per
series, with no overlap. This panel reads events from any data source and draws them where they can be read in order.

- One row per event from any table: SQL, CSV, Infinity, TestData. Columns found by their name, in the conventions of
  the Grafana annotations, or mapped.
- Prometheus series turned into intervals: an alert that fires, a link that is down, a metric above a threshold.
- Loki log lines as events, and the annotations of the dashboard, with the state history of Grafana-managed alerts, in
  a lane of their own.
- Lanes by column or by query, overlapping events stacked on rows, close dots grouped with their count.
- Named markers at a time or a dashboard variable, and the delta of each event to the first one: `+6 min`.
- Colours, data links and variables from the standard Grafana field config; the shared crosshair of the dashboard.
- A card on hover, data links or a detail drawer on click, a range selected with the pointer to zoom, a legend that
  hides severities and types, and the keyboard.

## Requirements

- Grafana 12.4 or later.
- Any data source that returns a table, a time series or log lines. No backend, nothing else to install.

## Quick start

Draw a timeline in a few minutes, with no data source to install:

1. Create a dashboard and add a visualization with the **TestData** data source.
2. Set **Scenario** to **CSV Content** and paste:

   ```csv
   time,timeEnd,title,lane,type,severity
   2026-10-30T10:00:00Z,,Manual QoS change on fw-marseille,Config,config,warning
   2026-10-30T10:06:00Z,2026-10-30T10:42:00Z,WAN link of Marseille saturated,Alerts,alert,critical
   2026-10-30T10:08:00Z,2026-10-30T10:40:00Z,Calls degraded,Calls,voice,critical
   2026-10-30T10:12:00Z,2026-10-30T11:05:00Z,INC0012345 Calls dropping in Marseille,Tickets,ticket,critical
   2026-10-30T10:38:00Z,2026-10-30T10:41:00Z,Compliance pipeline #1234,Deploy,deploy,info
   2026-10-30T10:41:00Z,,QoS profile restored,Config,config,resolved
   ```

3. Pick the **Event timeline** visualization.
4. Set the time range of the dashboard from `2026-10-30 09:45:00` to `2026-10-30 11:15:00`, in UTC.

Six events in five lanes, coloured by severity. Add a marker in **Markers** at `2026-10-30T10:00:00Z` for the deltas,
and switch **Density** to **Detailed** to read them next to each event.

## Data contract

The panel reads tables with one row per event, from every query of the panel. Each frame is read on its own, then all
the events are merged.

### Columns

The names follow the conventions of the Grafana annotations, so that an annotation query works as it is. Each column
can be mapped in **Data**; an unmapped one is found by its name, ignoring case, then by its type.

| Column     | Type           | Found by                                                            | Role                                                          |
| ---------- | -------------- | ------------------------------------------------------------------- | ------------------------------------------------------------- |
| `time`     | time           | `time`, `timestamp`, else the first time field                      | Start, the only column required                               |
| `timeEnd`  | time           | `timeEnd`, `time_end`, `end`, `endTime`, else the second time field | End of an interval; none, or the start, for an instant event  |
| `title`    | string         | `title`, else the first text column without another role            | Label; else the name of the frame or of the query             |
| `text`     | string         | `text`, `message`, `description`, `line`                            | Detail of the card                                            |
| `lane`     | string         | `lane`, `source`, `category`                                        | Lane; else the lane of the query, else the query name         |
| `type`     | string         | `type`, `kind`, `event_type`                                        | Family, which gives the icon; else the lane                   |
| `severity` | string, number | `severity`, `level`, `status`, `state`, `priority`                  | Colour, through the field config                              |
| `id`       | string         | `id`, `uid`, `fingerprint`, `alertId`                               | Rows of the same id in a query are merged, the latest winning |
| `tags`     | string         | `tags`, comma-separated                                             | Card                                                          |

Every other column is kept for the card and the data links. Times may be time fields, ISO texts, or numbers of
seconds, milliseconds or nanoseconds since the epoch. An end before the start is swapped, with a warning. Events
outside the time range are left out; intervals that overlap its edges are cut there and drawn open, faded on that side.

### Modes of a query

Each query has a mode, in **Data > Queries**, with the lane of all its events:

| Mode       | Reads                                                                                                     |
| ---------- | --------------------------------------------------------------------------------------------------------- |
| **Events** | A table, one row per event (the default).                                                                 |
| **Series** | Numeric series, turned into intervals: [Series turned into intervals](#series-turned-into-intervals).     |
| **Logs**   | Log lines, such as from Loki: one instant event per line, its first line as title, its level as severity. |
| **Ignore** | Nothing: a query used by a variable or another panel only.                                                |

The panel does not sort or filter the data before reading it: queries and Grafana transformations do that.

## Series turned into intervals

A query in **Series** mode turns each numeric series into intervals. Prometheus returns one series per set of labels;
each one becomes its own events, and its labels are kept for the card.

- **Detection**: _Presence_ for a series that only has points while the state is active, such as `ALERTS`; _Binary_
  for a 0/1 series that exists all the time, such as a recording rule; _Threshold_ for a continuous metric, active
  above (or below) the threshold. _Automatic_ reads 0/1 values with zeros as binary, ones alone as presence, and any
  other values as a threshold.
- **Gap tolerance**: an interval closes when no active point comes for this many steps of the query, 2.5 by default,
  so that a missed scrape does not cut it in two.
- **Extend by step**: an interval ends one step after its last point, so that a state seen in one scrape has a width.
- **Min duration**: shorter intervals are drawn as instant events.
- **Title**: a template of the labels, such as `${alertname} · ${instance}`; empty for the alert name, or the metric
  name. Dashboard variables work too.
- An interval active since the start of the time range, or still active at its end, is drawn open on that side.

The colour follows the `severity` label. The labels of a series are not columns of its frame: a data link reads them as
`${__field.labels.instance}`.

## Colours

The colour of an event comes from the field config of its severity, as on any panel: the colour scheme, the value
mappings and the thresholds, with the overrides by field or by query. Out of the box, the value mappings colour the
usual severities, alert states and log levels:

| Values                                    | Colour |
| ----------------------------------------- | ------ |
| `critical`, `error`, `firing`, `Alerting` | red    |
| `warning`, `warn`, `Pending`              | orange |
| `info`                                    | blue   |
| `resolved`, `ok`, `Normal`                | green  |

Any other value takes the fixed colour, the colour of the text by default. For a numeric severity, such as a priority,
switch the colour scheme to **From thresholds**. The colour of an annotation, when Grafana gives one, is kept.

## Lanes, markers and deltas

- **Lane order**: lanes listed first, in this order, with a label (dashboard variables work) and the colour of their
  border; the others follow in the order of their first event. **Show empty lanes** keeps the listed lanes without
  events.
- **Rows per lane**: overlapping events take the first free row of their lane, up to 4 by default; further ones are
  drawn over the last row, and grouped when they are dots.
- **Grouping distance**: dots closer than 12 px by default become one dot with their count, `×12`, coloured by their
  highest severity. Bars are never grouped.
- **Markers**: vertical lines at an ISO time, an epoch in ms, or a dashboard variable such as `${incident_start}`. With
  **Deltas**, each event gives its difference to the first marker, on hover and in the detailed density.
- **Icons**: the icon of each type, from the Grafana icon set: `alert` a bell, `deploy` a rocket, `config` a cog,
  `ticket` a clipboard, `log` a file, `user` a user.

## Interactions

| Gesture                      | Effect                                                                                      |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| Hover an event               | Its card: title, lane, start, end and duration, delta, severity, text and the other columns |
| Hover a group                | The number of events, the time they cover, and their count by severity                      |
| Click an event               | Its data link; a menu when it has several; its card in a drawer when it has none            |
| Click a group                | The list of its events in the drawer, each one opening its own links or card                |
| Drag across the lanes        | Zooms the dashboard on the range                                                            |
| Double-click a bar           | Zooms the dashboard on the bar, with a tenth of its duration on each side                   |
| Click the label of a lane    | Collapses it to one row, or expands it                                                      |
| Click an entry of the legend | Hides or shows the events of a severity or a type                                           |
| Hover another panel          | A line at the hovered time, with the shared crosshair of the dashboard                      |
| Tab, Enter, Escape           | Goes from event to event in time order, acts as a click, closes the drawer                  |

Data links come from the field config. Their variables are those of any data link: `${__data.fields.url}`,
`${__value.time}`, `${__field.labels.instance}`; on a bar, `${__from}` and `${__to}` are its start and end.

## Options

| Option                         | Default   | Effect                                                               |
| ------------------------------ | --------- | -------------------------------------------------------------------- |
| Data > Start, End, Title...    | Automatic | Column of each role                                                  |
| Data > Queries                 | Events    | Mode and lane of each query; options of the series mode              |
| Lanes > Lane order             |           | Order, labels and colours of the lanes                               |
| Lanes > Show empty lanes       | Off       | Listed lanes without events                                          |
| Lanes > Rows per lane          | 4         | Rows for overlapping events                                          |
| Appearance > Density           | Compact   | Detailed: titles right of the dots, and deltas; compact below 500 px |
| Appearance > Row height        | 24 px     |                                                                      |
| Appearance > Grouping distance | 12 px     | 0 groups nothing                                                     |
| Appearance > Legend            | On        |                                                                      |
| Appearance > Icons             | Six types | Icon of each type                                                    |
| Markers > Markers              |           | Label, time and colour of each marker                                |
| Markers > Deltas               | On        | Difference to the first marker                                       |
| Annotations > Annotations lane | On        | The annotations of the dashboard                                     |
| Annotations > Lane by tag      | Off       | The first tag of an annotation is its lane                           |
| Limits > Max events            | 5000      | Beyond, only the latest events are shown, with a warning             |

## Recipes

### Prometheus alerts

```promql
ALERTS{alertstate="firing", severity=~"critical|warning"}
```

Series mode, detection **Presence**, title `${alertname} · ${instance}`, a lane such as `Alerts`. The bars start and
end, within a step, when the alerts fired and resolved; their colour follows the `severity` label. A data link to
Alertmanager or LibreNMS reads the labels: `https://librenms.example.net/device/${__field.labels.instance}`. With a
recording rule that is 1 while an alert fires and 0 otherwise, use the **Binary** detection.

### A saturation, or a link state, by threshold

```promql
rate(ifHCInOctets{ifName="wan0"}[5m]) * 8 / (ifHighSpeed * 1e6)
```

Series mode, detection **Threshold**, threshold `0.9`, title `WAN saturated ${instance}`: an interval for each time
the link was used above 90 %, from the raw metric, without an alert rule. In the same way, `ifOperStatus` with a
threshold of `1.5` gives the times an interface was down, and `up` with **Below** and `0.5` the times a target was
unreachable.

### Key logs from Loki

```logql
{job="syslog", host="fw-marseille"} |= "config" | logfmt
```

Logs mode, lane `Config`: one event per line, its first line as title, its severity from the `detected_level` or
`level` label. `${__value.time}` is the time of a line, for a data link to Explore or to a dashboard around it. For
bars rather than dots, turn the logs into series with a metric query, such as
`count_over_time({job="syslog"} |= "link down" [1m])` in Series mode with a threshold, or use a table that already pairs
the start and the end.

### Configuration changes from Oxidized or GitLab

From a SQL table, or the commits of the configuration repository through the Infinity data source:

```sql
SELECT changed_at AS time, CONCAT('Change on ', device, ' by ', author) AS title,
       'Config' AS lane, 'config' AS type, 'warning' AS severity, url, device
FROM config_changes
WHERE $__timeFilter(changed_at)
```

Events mode. With Infinity on `https://gitlab.example.net/api/v4/projects/42/repository/commits`, map **Start** to
`created_at` and **Title** to `title`, and set the lane of the query to `Config`. A data link `${__data.fields.url}`
opens the change in Oxidized or GitLab.

### Deployments

```sql
SELECT started_at AS time, finished_at AS "timeEnd", CONCAT('pipeline #', id) AS title,
       'Deploy' AS lane, 'deploy' AS type, status AS severity
FROM pipelines
WHERE $__timeFilter(started_at)
```

Events mode: a bar for each pipeline, from its start to its end. A CSV file with the same columns works too.

### Tickets from GLPI or ServiceNow

With Infinity on the incident table, such as `https://example.service-now.com/api/now/table/incident`: map **Start** to
`opened_at`, **End** to `closed_at`, **Title** to `short_description` (or a computed column with the number) and
**Severity** to `priority`. A ticket still open has no end: a dot at its opening. For the colour of a numeric
priority, add value mappings such as `1 - Critical` in red.

### Annotations and Grafana-managed alerts

With **Annotations lane** on, the annotations of the dashboard (the built-in **Annotations & Alerts** query and any
other annotation query) go to an `Annotations` lane, without a query: manual annotations, deployments marked by a CI,
and the state history of the Grafana-managed alerts, whose new state, such as `Alerting` or `Normal`, is the severity.
**Lane by tag** puts each annotation in the lane of its first tag, to part `deploy` from `incident`.

### Markers from dashboard variables

Two text box variables, `incident_start` and `incident_end`, hold ISO times. Two markers, `Start` at
`${incident_start}` and `Resolution` at `${incident_end}`, frame the incident, and every event gives its delta to the
start. A marker whose variable is empty is not drawn.

## Troubleshooting

The panel draws what it can and lists the problems of the data under the warning icon of its corner:

- **No time column**: no time field, and no column named `time` or `timestamp`. Map the start in **Data > Start**.
- **Rows have no start time**: their start is empty or not a time; they are left out.
- **Event ends before it starts**: its start and end were swapped.
- **Only the latest N are shown**: raise **Max events**, or narrow the query.
- **Marker is not a time**: its value, after the variables, is neither an ISO time nor an epoch in ms.

**No events in this time range** while the query returns rows: check the time range, then the mode of the query, and
for a series the detection and its threshold.

## Feedback and contributing

Bugs and ideas are welcome in the [issues](https://github.com/Kentrow/grafana-eventtimeline-panel/issues). To work on
the code, see [CONTRIBUTING.md](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/CONTRIBUTING.md).

## License

[Apache 2.0](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/LICENSE)
