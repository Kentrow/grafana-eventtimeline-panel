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

## Feedback and contributing

Bugs and ideas are welcome in the [issues](https://github.com/Kentrow/grafana-eventtimeline-panel/issues). To work on
the code, see [CONTRIBUTING.md](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/CONTRIBUTING.md).

## License

[Apache 2.0](https://github.com/Kentrow/grafana-eventtimeline-panel/blob/main/LICENSE)
