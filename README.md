# Event timeline panel for Grafana

[![CI](https://github.com/Kentrow/grafana-eventtimeline-panel/actions/workflows/ci.yml/badge.svg)](https://github.com/Kentrow/grafana-eventtimeline-panel/actions/workflows/ci.yml)
[![Grafana](https://img.shields.io/badge/dynamic/json?logo=grafana&label=Grafana&color=F47A20&query=%24.dependencies.grafanaDependency&url=https%3A%2F%2Fraw.githubusercontent.com%2FKentrow%2Fgrafana-eventtimeline-panel%2Fmain%2Fsrc%2Fplugin.json)](https://grafana.com/docs/grafana/latest/)
[![License](https://img.shields.io/github/license/Kentrow/grafana-eventtimeline-panel)](LICENSE)

Discrete events, instant or with a duration, on a horizontal time axis, in lanes, with overlapping events stacked: an
incident story, a schedule of jobs, the life of a network site over a week. Events come from any data source: tables
from SQL, CSV or Infinity, Loki logs, Prometheus series turned into intervals, and the annotations of the dashboard.

The panel is in development: the documentation of its data contract, options and recipes comes with version 1.0.

**[User documentation](src/README.md)**: it is also the page of the plugin in the Grafana catalog.

## Try it locally

Requirements: Node.js 24.5 or later, and Docker.

```bash
npm install
npm run build
docker compose up
```

Then open <http://localhost:3000> (anonymous access, no login) and the dashboards tagged `event-timeline`:
**Incident story: Marseille WAN saturation** tells, lane by lane, how a manual QoS change saturated a WAN link, from
the configuration change to its fix by the compliance pipeline. Its data comes from TestData: no account, no external
service.

## Feedback and contributing

Bugs and ideas are welcome in the [issues](https://github.com/Kentrow/grafana-eventtimeline-panel/issues). To work on
the code, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[Apache 2.0](LICENSE)
