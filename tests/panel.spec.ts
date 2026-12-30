import { readFileSync } from 'fs';
import { join } from 'path';
import { test, expect } from '@grafana/plugin-e2e';

// The provisioned dashboard.json feeds the panel the incident-story fixture through TestData (CSV content).

test('draws the incident story: six lanes, their events and the two markers', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('Incident story').locator;
  await expect(panel.getByTestId('lane-label')).toHaveText([
    'Configuration',
    'Syslog',
    'Alerts',
    'Calls',
    'Tickets',
    'Pipeline',
  ]);
  await expect(panel.getByTestId('event')).toHaveCount(17);
  await expect(panel.getByTestId('marker')).toHaveText(['Incident start', 'Resolution']);
});

test('says so when there is no event', async ({ gotoDashboardPage, readProvisionedDashboard }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  await expect(dashboardPage.getPanelByTitle('No events').locator).toContainText('No events in this time range');
});

test('shows the card of an event on hover', async ({ gotoDashboardPage, readProvisionedDashboard, page }) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('Incident story').locator;
  await panel.getByRole('img', { name: /^WanSaturated fw-marseille,/ }).hover();
  const tooltip = page.getByTestId('event-tooltip');
  await expect(tooltip).toContainText('Alerts');
  await expect(tooltip).toContainText('36 min');
  await expect(tooltip).toContainText('critical');
});

test('zooms the dashboard on a range selected in the lanes', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const lanes = dashboardPage.getPanelByTitle('Incident story').locator.getByTestId('lanes');
  const box = (await lanes.boundingBox())!;
  const x0 = Number(await lanes.getAttribute('data-x0'));
  await page.mouse.move(box.x + x0 + 200, box.y + 100);
  await page.mouse.down();
  await page.mouse.move(box.x + x0 + 500, box.y + 100, { steps: 5 });
  await page.mouse.up();
  await expect(page).not.toHaveURL(/from=2026-10-30T09:30/);
  const params = new URL(page.url()).searchParams;
  const [from, to] = [Date.parse(params.get('from')!), Date.parse(params.get('to')!)];
  expect(from).toBeGreaterThan(Date.parse('2026-10-30T09:30:00Z'));
  expect(to).toBeLessThan(Date.parse('2026-10-30T11:15:00Z'));
  expect(to - from).toBeGreaterThan(10 * 60_000);
});

test('opens the link of a configuration change in a new tab', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('Incident story').locator;
  // The example domain does not exist: the new tab gets a page of its own.
  await page.context().route('https://oxidized.example.net/**', (route) => route.fulfill({ body: 'Oxidized' }));
  const popup = page.waitForEvent('popup');
  await panel.getByRole('img', { name: /^Manual change: QoS profile/ }).click();
  expect((await popup).url()).toBe('https://oxidized.example.net/node/version/fw-marseille/1042');
});

test('draws the ALERTS of the Prometheus fixture as bars, one per firing period', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
}) => {
  const fixture = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'prometheus-alerts.json'), 'utf8'));
  const dashboard = await readProvisionedDashboard({ fileName: 'series.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('ALERTS by presence').locator;
  await expect(panel.getByTestId('event')).toHaveCount(fixture.expected.length);
  await expect(
    panel
      .getByRole('img', { name: /^WanSaturated · fw-marseille,/ })
      .first()
      .locator('rect')
  ).toBeVisible();
});

test('shows an annotation of the dashboard in the Annotations lane', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'annotations.json' });
  const created = await page.request.post('/api/annotations', {
    data: {
      dashboardUID: dashboard.uid,
      time: Date.parse('2026-10-30T10:15:00Z'),
      tags: ['incident'],
      text: 'War room opened',
    },
  });
  expect(created.ok()).toBe(true);
  const { id } = await created.json();
  try {
    const dashboardPage = await gotoDashboardPage(dashboard);
    const panel = dashboardPage.getPanelByTitle('Deployments and annotations').locator;
    await expect(panel.getByTestId('lane-label').filter({ hasText: 'Annotations' })).toBeVisible();
    await expect(panel.getByRole('img', { name: /^War room opened,/ })).toBeVisible();
  } finally {
    await page.request.delete(`/api/annotations/${id}`);
  }
});

test('hides the events of a type from the legend, and shows them again', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('Incident story').locator;
  const toggle = panel.getByTestId('legend').getByRole('button', { name: /^alert/ });
  await toggle.click();
  await expect(panel.getByTestId('event')).toHaveCount(14);
  await toggle.click();
  await expect(panel.getByTestId('event')).toHaveCount(17);
});

test('closes the drawer of an event that a new time range leaves out, without error', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('Incident story').locator;
  // The last Syslog event, without a link: a click opens its card in the drawer.
  await panel.getByRole('img', { name: /^configuration changed by pipeline on ge-0\/0\/1,/ }).click();
  await expect(page.getByTestId('detail-drawer')).toContainText('configuration changed by pipeline');
  await dashboardPage.timeRange.set({ from: '2026-10-30 09:30:00', to: '2026-10-30 10:07:00' });
  await expect(panel.getByRole('img', { name: /^configuration changed by jdupont on ge-0\/0\/1,/ })).toBeVisible();
  await expect(page.getByTestId('detail-drawer')).toHaveCount(0);
  await expect(panel).not.toContainText('An unexpected error happened');
});

test('moves the marker when the variable of its time changes', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
  page,
}) => {
  const dashboard = await readProvisionedDashboard({ fileName: 'dashboard.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('Incident story').locator;
  const start = panel.getByTestId('marker').filter({ hasText: 'Incident start' }).locator('text');
  const before = await start.getAttribute('x');
  // The textbox of the variable, next to its label in the variables bar.
  const label = dashboardPage.getByGrafanaSelector(
    dashboardPage.ctx.selectors.pages.Dashboard.SubMenu.submenuItemLabels('Incident start')
  );
  const variable = label.locator('xpath=..').locator('input');
  await variable.fill('2026-10-30T10:30:00Z');
  await variable.press('Enter');
  await expect(start).not.toHaveAttribute('x', before!);
});
