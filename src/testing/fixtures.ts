import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import { DataFrame, DataFrameJSON, dataFrameFromJSON, FieldType, toDataFrame } from '@grafana/data';

const FIXTURES = join(__dirname, '..', '..', 'tests', 'fixtures');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/;

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') {
        quoted = false;
      } else {
        cell += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      rows.push([...row, cell]);
      row = [];
      cell = '';
    } else if (c !== '\r') {
      cell += c;
    }
  }
  if (cell !== '' || row.length > 0) {
    rows.push([...row, cell]);
  }
  return rows;
}

/**
 * As TestData's CSV content types it: ISO dates are time fields in epoch ms, numbers are number fields, empty cells
 * are null.
 */
export function csvToFrame(text: string, refId: string): DataFrame {
  const [header, ...rows] = parseCsv(text.trim());
  return toDataFrame({
    refId,
    fields: header.map((name, i) => {
      const cells = rows.map((r) => r[i] ?? '');
      const filled = cells.filter((c) => c !== '');
      if (filled.length > 0 && filled.every((c) => ISO_DATE.test(c))) {
        return { name, type: FieldType.time, values: cells.map((c) => (c === '' ? null : Date.parse(c))) };
      }
      if (filled.length > 0 && filled.every((c) => c.trim() !== '' && Number.isFinite(Number(c)))) {
        return { name, type: FieldType.number, values: cells.map((c) => (c === '' ? null : Number(c))) };
      }
      return { name, type: FieldType.string, values: cells.map((c) => (c === '' ? null : c)) };
    }),
  });
}

/**
 * Frames of a fixture of `tests/fixtures`: `name.csv` as a TestData CSV content query of refId `name`, `name.json` as
 * the frames of a query result, as the data source query API returns them, or one frame per file of the `name/`
 * directory, its refId named after the file.
 */
export function loadFixture(name: string): DataFrame[] {
  const path = join(FIXTURES, name);
  if (statSync(path, { throwIfNoEntry: false })?.isDirectory()) {
    return readdirSync(path)
      .filter((f) => f.endsWith('.csv'))
      .sort()
      .flatMap((f) => loadFixture(join(name, f.replace(/\.csv$/, ''))));
  }
  const refId = name.split('/').pop()!;
  if (statSync(`${path}.json`, { throwIfNoEntry: false })) {
    const json: { frames: DataFrameJSON[] } = JSON.parse(readFileSync(`${path}.json`, 'utf8'));
    return json.frames.map((frame) => ({ ...dataFrameFromJSON(frame), refId: frame.schema?.refId ?? refId }));
  }
  return [csvToFrame(readFileSync(`${path}.csv`, 'utf8'), refId)];
}

/**
 * Annotation frame as Grafana gives it to a panel in `data.annotations`: the annotations of `name.json`, a list of
 * annotation events, made into one frame.
 */
export function loadAnnotations(name: string): DataFrame[] {
  const events: Array<Record<string, unknown>> = JSON.parse(readFileSync(join(FIXTURES, `${name}.json`), 'utf8'));
  return [toDataFrame(events)];
}
