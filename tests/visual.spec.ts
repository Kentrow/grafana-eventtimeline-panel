import { test, expect } from '@grafana/plugin-e2e';

// Screenshots of the incident story in both themes, compared with the baselines of visual.spec.ts-snapshots. They run
// in the Playwright image of Docker against the Grafana version of docker-compose.yaml, the same on a laptop and in
// CI: `npm run e2e:visual`, and `npm run e2e:visual:update` to accept a change of the drawing.

for (const theme of ['dark', 'light']) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: 1600, height: 900 });
    });

    test('should draw the incident story as before', async ({ gotoDashboardPage, readProvisionedDashboard, page }) => {
      const dashboard = await readProvisionedDashboard({ fileName: 'incident-story.json' });
      const dashboardPage = await gotoDashboardPage({ ...dashboard, queryParams: new URLSearchParams({ theme }) });
      await page.evaluate(() => document.fonts.ready);
      const panel = dashboardPage.getPanelByTitle('Incident story').locator.getByTestId('event-timeline');
      await expect(panel).toHaveScreenshot(`${theme}-incident-story.png`);
    });

    test('should draw the card and the drawer of an event as before', async ({
      gotoDashboardPage,
      readProvisionedDashboard,
      page,
    }) => {
      const dashboard = await readProvisionedDashboard({ fileName: 'incident-story.json' });
      const dashboardPage = await gotoDashboardPage({ ...dashboard, queryParams: new URLSearchParams({ theme }) });
      await page.evaluate(() => document.fonts.ready);
      const panel = dashboardPage.getPanelByTitle('Incident story').locator;
      const bar = panel.getByRole('img', { name: /^WanSaturated fw-marseille,/ });
      await bar.hover();
      await expect(page.getByTestId('event-tooltip')).toHaveScreenshot(`${theme}-card.png`);
      await panel.getByRole('img', { name: /^Calls degraded/ }).click();
      await expect(panel.getByTestId('detail-drawer')).toHaveScreenshot(`${theme}-drawer.png`);
    });
  });
}
