import { test, expect } from '@grafana/plugin-e2e';

test('should load the panel from the provisioned dashboard', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  await expect(dashboardPage.getPanelByTitle('Event timeline').locator).toContainText('No events in this time range');
});

test('should be offered as a visualization', async ({ panelEditPage, readProvisionedDataSource, page }) => {
  const ds = await readProvisionedDataSource({ fileName: 'datasources.yml' });
  await panelEditPage.datasource.set(ds.name);
  await panelEditPage.setVisualization('Event timeline');
  await expect(page.getByTestId('event-timeline-empty')).toBeVisible();
});
