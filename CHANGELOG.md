# Changelog

## 0.1.0 (unreleased)

- Empty panel that installs and loads in Grafana 12.4 and later.
- Events from tables of any data source, one row per event: columns found by their name, in the conventions of the
  Grafana annotations (`time`, `timeEnd`, `title`, `text`, `lane`, `type`, `severity`, `id`, `tags`), or mapped. An
  end before the start is swapped, rows of the same id are merged, intervals are cut at the time range.
- Loki log lines in logs mode: one event per line, with its level.
- Annotations of the dashboard, including the state history of Grafana-managed alerts, in a lane of their own.
