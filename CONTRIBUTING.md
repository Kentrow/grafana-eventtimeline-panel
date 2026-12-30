# Contributing

Thanks for your interest in the event timeline panel. Bugs and feature requests go to the
[issues](https://github.com/Kentrow/grafana-eventtimeline-panel/issues), whose forms ask for what helps most: for a
bug, the table that the panel receives (Query inspector, Data tab). Security vulnerabilities are reported privately, as
[SECURITY.md](SECURITY.md) says.

## Development

Requirements: Node.js 24.5 or later, and Docker.

```bash
npm install
npm run hooks      # once: checks the commit messages
npm run dev        # build in watch mode
npm run server     # Grafana on http://localhost:3000, Prometheus on :9090, fake exporter
npm run typecheck
npm run lint
npm run test       # unit tests, watch mode; npm run test:ci for one run
npm run test:perf  # performance budgets of large.csv, run apart and in band (PERF_BUDGET_FACTOR=2 on a slow machine)
npm run e2e        # Playwright tests against the running server, memory over 100 refreshes included
npm run e2e:visual # screenshots of the incident story compared with their baselines, in Docker
```

Changes to `src/plugin.json` need a restart of the Grafana server. The server runs the oldest Grafana version the
plugin supports; set `GRAFANA_VERSION` to try another one.

## Project rules

- `src/data/` and `src/layout/` are pure functions, without React, DOM, state, theme or I/O, and tested with Jest. The
  components only draw what they compute.
- No `any`. Frames are typed with `DataFrame` and `Field` from `@grafana/data`.
- Colours, spacing and typography come from the Grafana theme; styles use Emotion with `useStyles2`. The colours of the
  events come from the standard field config only (colour scheme, value mappings, thresholds).
- Only the public API of `@grafana/data`, `@grafana/ui` and `@grafana/runtime`.
- Do not change anything in `.config/`: it belongs to `@grafana/create-plugin`, which updates it with
  `npx @grafana/create-plugin@latest update`, run by hand now and then in a pull request of its own (Dependabot
  updates the dependencies, not the scaffold). Extend the configurations from the files at the root instead, as
  `webpack.config.ts` does.
- The user documentation is `src/README.md`, the page of the plugin in the catalog.

## Test data

`tests/fixtures/` holds the reference data sets of the unit tests, loaded by `src/testing/fixtures.ts`:

- `name.csv`: a table as the TestData CSV content scenario gives it (ISO dates are time fields, numbers are number
  fields, empty cells are null), its refId named after the file. A directory holds one CSV per query.
- `name.json`: the frames of a query result, as `/api/ds/query` returns them, such as the Loki log lines of
  `loki-syslog.json`.
- `annotations-*.json`: annotations as `/api/annotations` returns them, made into the frame that a panel receives.

`prometheus-alerts.json` holds the `ALERTS` of the dev stack, as Grafana gives them to a panel, and the firing periods
read from the raw evaluations of Prometheus, which the series mode must match within a step. To capture it again,
let `npm run server` run for half an hour or more, then run `node scripts/capture-prometheus-fixture.mjs`.

`large.csv`, 5000 events in 8 lanes over a day, is written by `npm run fixtures` for the performance budgets of the
specification: 2000 events drawn in less than 150 ms, 5000 in less than 400 ms, the layout and the groups computed
again in less than 50 ms, and the pointer followed within a frame (`src/performance.perf.test.tsx`), and no memory
growth over 100 refreshes (`tests/perf.spec.ts`).

`npm run dashboards` writes the provisioned dashboards from the fixtures, as TestData queries:
`incident-story.json`, the demo; `dashboard.json`, the dashboard of the e2e tests; `series.json`, the `ALERTS` fixture
played back as raw frames; and `live.json`, the Prometheus recipes on the live metrics of `dev/exporter`, whose links
saturate and ports go down now and then, and the alerts of `dev/rules.yml`; `annotations.json` and `perf.json` serve the
e2e tests of the Annotations lane and of the memory.

## Screenshots and visual tests

The catalog shows the screenshots of `src/img/` listed in `src/plugin.json`. Retake them when the drawing changes, with
`node scripts/screenshots.mjs`, from the dev stack running for an hour or more (`npm run build && npm run server`), so
that the live dashboard has alerts.

`tests/visual.spec.ts` compares the incident story, the card and the drawer of an event, in the dark and light themes,
with the baselines of `tests/visual.spec.ts-snapshots/`. Text is rendered differently from one system to another, so
`npm run e2e:visual` runs them in the Playwright image of Docker, joined to the network of the Grafana container:
start the server first. When the drawing changes on purpose, write the baselines again with
`npm run e2e:visual:update`, look at the new images and commit them with the change. When the CI job fails, its
`visual-differences` artifact holds the expected, actual and diff images. Never edit
`provisioning/dashboards/*.json` by hand: change `scripts/generate-dashboards.mjs` and run it. The CI fails when the
committed dashboards differ from what the script writes.

## Commit messages

[Conventional commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `perf:`,
`build:`, `ci:` or `chore:`, an optional scope, and a header of 100 characters at most. Commit messages and the code
carry no attribution to tools or assistants. `npm run hooks` installs the `commit-msg` hook of `.githooks/`, which
checks both; the CI checks every commit of a pull request again.

## Pull requests

Before opening one, run `npm run typecheck`, `npm run lint`, `npm run test:ci` and, for a change of the drawing or the
interactions, `npm run e2e`. Add a line to `CHANGELOG.md` under the next version. The CI also runs the full plugin
validator on the archive, as the review of the catalog does; to run it yourself, zip `dist` in a folder named after the
plugin id and run `npx -y @grafana/plugin-validator@latest -sourceCodeUri file://./ <archive>.zip`.

## Releases

1. Update `CHANGELOG.md`: version, date, changes grouped by type.
2. `npm version <major|minor|patch>`, then `git push origin main --follow-tags`.
3. The Release workflow builds the plugin with a provenance attestation, runs the plugin validator and creates a draft
   GitHub release. Review it and publish it.
4. Submit the archive and its SHA1 from the release on grafana.com, under My Plugins.
