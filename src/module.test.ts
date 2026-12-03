import { get } from 'lodash';
import { PanelOptionsEditorBuilder, standardEditorsRegistry } from '@grafana/data';
import { plugin, STARTER_MAPPINGS } from './module';
import { DEFAULT_OPTIONS, EVENT_ROLES, EventTimelineOptions } from './types';

// Grafana fills the registry of the option editors at run time.
standardEditorsRegistry.setInit(() =>
  ['field-name', 'boolean', 'number', 'text', 'select', 'radio'].map((id) => ({ id, name: id, editor: () => null }))
);

const items = () => {
  const builder = new PanelOptionsEditorBuilder<EventTimelineOptions>();
  plugin.getPanelOptionsSupplier()(builder, { data: [] });
  return builder.getItems();
};

describe('options of the panel', () => {
  it('have the defaults of DEFAULT_OPTIONS', () => {
    for (const item of items()) {
      if (item.defaultValue !== undefined) {
        expect([item.path, item.defaultValue]).toEqual([item.path, get(DEFAULT_OPTIONS, item.path)]);
      }
    }
  });

  it('map every column of an event', () => {
    const paths = items().map((i) => i.path);
    EVENT_ROLES.forEach((role) => expect(paths).toContain(`fieldMapping.${role}`));
  });

  it('colour the events by value mappings of the severity out of the box', () => {
    expect(STARTER_MAPPINGS[0].options).toMatchObject({
      critical: { color: 'red' },
      warning: { color: 'orange' },
      info: { color: 'blue' },
      resolved: { color: 'green' },
    });
  });

  it('asks Grafana for the annotations of the dashboard', () => {
    expect(plugin.dataSupport.annotations).toBe(true);
  });

  it('brings the options of an older version to the current shape', () => {
    expect(plugin.onPanelMigration).toBeDefined();
  });
});
