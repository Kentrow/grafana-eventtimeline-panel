import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { FieldType, StandardEditorContext, toDataFrame } from '@grafana/data';
import { ListEditor } from './ListEditor';
import { QueriesEditor } from './QueriesEditor';
import { QueryOptions } from '../types';

const frame = (refId: string) => toDataFrame({ refId, fields: [{ name: 'time', type: FieldType.time, values: [1] }] });

const context = (refIds: string[]): StandardEditorContext<unknown> => ({ data: refIds.map(frame) });

describe('QueriesEditor', () => {
  const item = { id: 'queries', name: 'Queries' };

  it('lists each query of the data once, with its mode and lane', () => {
    render(
      <QueriesEditor
        value={{ B: { lane: 'Logs' } }}
        onChange={jest.fn()}
        context={context(['A', 'B', 'A'])}
        item={item}
      />
    );
    expect(screen.getAllByTestId('query-refid').map((e) => e.textContent)).toEqual(['A', 'B']);
    expect(screen.getByLabelText('Lane of query B')).toHaveValue('Logs');
  });

  it('keeps the options of a query that returned no frame', () => {
    render(
      <QueriesEditor value={{ Z: { mode: 'ignore' } }} onChange={jest.fn()} context={context(['A'])} item={item} />
    );
    expect(screen.getAllByTestId('query-refid').map((e) => e.textContent)).toEqual(['A', 'Z']);
  });

  it('sets the lane of a query', () => {
    const onChange = jest.fn();
    render(<QueriesEditor value={{}} onChange={onChange} context={context(['A'])} item={item} />);
    const input = screen.getByLabelText('Lane of query A');
    fireEvent.change(input, { target: { value: 'Config' } });
    fireEvent.blur(input);
    expect(onChange).toHaveBeenCalledWith({ A: { lane: 'Config' } } satisfies Record<string, QueryOptions>);
  });

  it('sets the mode of a query', () => {
    const onChange = jest.fn();
    render(<QueriesEditor value={{ A: { lane: 'x' } }} onChange={onChange} context={context(['A'])} item={item} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Logs' }));
    expect(onChange).toHaveBeenCalledWith({ A: { lane: 'x', mode: 'logs' } });
  });
});

describe('QueriesEditor, series mode', () => {
  const item = { id: 'queries', name: 'Queries' };

  it('offers the series mode, and its options only in that mode', () => {
    const onChange = jest.fn();
    const { rerender } = render(<QueriesEditor value={{}} onChange={onChange} context={context(['A'])} item={item} />);
    expect(screen.queryByLabelText('Title template of query A')).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: 'Series' }));
    expect(onChange).toHaveBeenCalledWith({ A: { mode: 'series' } });
    rerender(
      <QueriesEditor value={{ A: { mode: 'series' } }} onChange={onChange} context={context(['A'])} item={item} />
    );
    expect(screen.getByLabelText('Title template of query A')).toBeInTheDocument();
  });

  it('sets the options of the conversion', () => {
    const onChange = jest.fn();
    render(
      <QueriesEditor
        value={{ A: { mode: 'series', series: { detection: 'threshold' } } }}
        onChange={onChange}
        context={context(['A'])}
        item={item}
      />
    );
    const title = screen.getByLabelText('Title template of query A');
    fireEvent.change(title, { target: { value: '${alertname} · ${instance}' } });
    fireEvent.blur(title);
    expect(onChange).toHaveBeenLastCalledWith({
      A: { mode: 'series', series: { detection: 'threshold', titleTemplate: '${alertname} · ${instance}' } },
    });
    const threshold = screen.getByLabelText('Threshold of query A');
    fireEvent.change(threshold, { target: { value: '0.9' } });
    fireEvent.blur(threshold);
    expect(onChange).toHaveBeenLastCalledWith({
      A: { mode: 'series', series: { detection: 'threshold', threshold: 0.9 } },
    });
  });
});

describe('ListEditor', () => {
  interface Row {
    name: string;
  }
  const renderList = (value: Row[], onChange = jest.fn()) => {
    render(
      <ListEditor<Row>
        value={value}
        onChange={onChange}
        newItem={() => ({ name: '' })}
        addLabel="Add lane"
        renderItem={(row, update) => (
          <input aria-label="name" value={row.name} onChange={(e) => update({ name: e.target.value })} />
        )}
      />
    );
    return onChange;
  };

  it('adds an item', () => {
    const onChange = renderList([{ name: 'A' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Add lane' }));
    expect(onChange).toHaveBeenCalledWith([{ name: 'A' }, { name: '' }]);
  });

  it('changes, moves and removes an item', () => {
    const onChange = renderList([{ name: 'A' }, { name: 'B' }]);
    fireEvent.change(screen.getAllByLabelText('name')[1], { target: { value: 'C' } });
    expect(onChange).toHaveBeenLastCalledWith([{ name: 'A' }, { name: 'C' }]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Move up' })[1]);
    expect(onChange).toHaveBeenLastCalledWith([{ name: 'B' }, { name: 'A' }]);
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove' })[0]);
    expect(onChange).toHaveBeenLastCalledWith([{ name: 'B' }]);
  });

  it('reads a missing list as empty', () => {
    render(
      <ListEditor<Row>
        value={undefined}
        onChange={jest.fn()}
        newItem={() => ({ name: '' })}
        addLabel="Add"
        renderItem={() => null}
      />
    );
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });
});
