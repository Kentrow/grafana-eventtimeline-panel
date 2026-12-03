import React from 'react';
import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';
import { Button, IconButton, useStyles2 } from '@grafana/ui';

interface Props<T> {
  value: T[] | undefined;
  onChange: (value: T[]) => void;
  newItem: () => T;
  addLabel: string;
  /** Fields of an item; `update` replaces it. */
  renderItem: (item: T, update: (item: T) => void) => React.ReactNode;
}

/** Ordered list of items in the panel options: added, changed, moved up and removed one by one. */
export function ListEditor<T>({ value, onChange, newItem, addLabel, renderItem }: Props<T>) {
  const styles = useStyles2(getStyles);
  const items = value ?? [];
  const replace = (index: number, item: T) => onChange(items.map((current, i) => (i === index ? item : current)));
  const moveUp = (index: number) => {
    const next = [...items];
    [next[index - 1], next[index]] = [next[index], next[index - 1]];
    onChange(next);
  };
  return (
    <div className={styles.list}>
      {items.map((item, index) => (
        <div key={index} className={styles.item}>
          <div className={styles.fields}>{renderItem(item, (updated) => replace(index, updated))}</div>
          <IconButton name="arrow-up" tooltip="Move up" disabled={index === 0} onClick={() => moveUp(index)} />
          <IconButton name="trash-alt" tooltip="Remove" onClick={() => onChange(items.filter((_, i) => i !== index))} />
        </div>
      ))}
      <Button icon="plus" variant="secondary" size="sm" onClick={() => onChange([...items, newItem()])}>
        {addLabel}
      </Button>
    </div>
  );
}

const getStyles = (theme: GrafanaTheme2) => ({
  list: css({
    display: 'flex',
    flexDirection: 'column',
    gap: theme.spacing(1),
    alignItems: 'flex-start',
  }),
  item: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    width: '100%',
  }),
  fields: css({
    display: 'flex',
    flex: 1,
    gap: theme.spacing(0.5),
    minWidth: 0,
  }),
});
