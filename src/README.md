# Event timeline panel

[![CI](https://github.com/Kentrow/grafana-eventtimeline-panel/actions/workflows/ci.yml/badge.svg)](https://github.com/Kentrow/grafana-eventtimeline-panel/actions/workflows/ci.yml)
[![Grafana](https://img.shields.io/badge/dynamic/json?logo=grafana&label=Grafana&color=F47A20&query=%24.dependencies.grafanaDependency&url=https%3A%2F%2Fraw.githubusercontent.com%2FKentrow%2Fgrafana-eventtimeline-panel%2Fmain%2Fsrc%2Fplugin.json)](https://grafana.com/docs/grafana/latest/)
[![License](https://img.shields.io/github/license/Kentrow/grafana-eventtimeline-panel)](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/LICENSE)

Discrete events, instant or with a duration, on a horizontal time axis, in lanes, with overlapping events stacked: an
incident story, a schedule of jobs, the life of a network site over a week.

The panel reads one row per event from any data source, turns Prometheus series into intervals, and shows the
annotations of the dashboard in a lane of their own. Colours, data links and variables come from the standard Grafana
field config.

The panel is in development: the documentation of its data contract, options and recipes comes with version 1.0.

## Series turned into intervals

A query in **Series** mode (**Data > Queries**) turns each numeric series into intervals: an alert that fires, a job
that runs, a link that is down. Prometheus returns one series per set of labels; each one becomes its own events, and
its labels are kept for the tooltip.

- **Detection**: _Presence_ for a series that only has points while the state is active, such as `ALERTS`; _Binary_
  for a 0/1 series that exists all the time, such as a recording rule; _Threshold_ for a continuous metric, active
  above (or below) the threshold. _Automatic_ reads 0/1 values with zeros as binary, ones alone as presence, and any
  other values as a threshold.
- **Gap tolerance**: an interval closes when no active point comes for this many steps, 2.5 by default, so that a
  missed scrape does not cut it in two.
- **Extend by step**: an interval ends one step after its last point, so that a state seen in one scrape has a width.
- **Title**: a template of the labels, such as `${alertname} · ${instance}`; empty for the alert name, or the metric
  name. Dashboard variables work too.
- An interval active since the start of the time range, or still active at its end, is drawn open on that side.

The colour follows the `severity` label, through the value mappings of the panel: `critical` in red, `warning` in
orange, `info` in blue, `resolved` in green, out of the box.

### Prometheus alerts

```promql
ALERTS{alertstate="firing", severity=~"critical|warning"}
```

Series mode, detection **Presence**, title `${alertname} · ${instance}`. The bars start and end, within a step, when
the alerts fired and resolved. The labels of a series are not columns of its frame: a data link reads them as
`${__field.labels.instance}`, for instance `https://librenms.example.net/device/${__field.labels.instance}`, and
`${__from}` and `${__to}` are the bounds of the bar. With a recording rule that is 1 while an alert fires and 0 otherwise, use the
**Binary** detection.

### A saturation, or a link state, by threshold

```promql
rate(ifHCInOctets{ifName="wan0"}[5m]) * 8 / (ifHighSpeed * 1e6)
```

Series mode, detection **Threshold**, threshold `0.9`, title `WAN saturated ${instance}`: an interval for each time
the link was used above 90 %, from the raw metric, without an alert rule. In the same way, `ifOperStatus` with a
threshold of `1.5` gives the times an interface was down, and `up` with **Below** and `0.5` the times a target was
unreachable.

## Feedback and contributing

Bugs and ideas are welcome in the [issues](https://github.com/Kentrow/grafana-eventtimeline-panel/issues). To work on
the code, see [CONTRIBUTING.md](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/CONTRIBUTING.md).

## License

[Apache 2.0](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/LICENSE)
