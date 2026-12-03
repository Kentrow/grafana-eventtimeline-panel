import { test, expect } from '@grafana/plugin-e2e';

// No memory leak over 100 consecutive refreshes (section 10 of the specification): the JavaScript heap, measured after
// a garbage collection, grows no more between the 20th and the 100th refresh than a fraction of what the panel draws.
test('keeps its memory over 100 refreshes of 5000 events', async ({
  gotoDashboardPage,
  readProvisionedDashboard,
  page,
}) => {
  test.setTimeout(180_000);
  const dashboard = await readProvisionedDashboard({ fileName: 'perf.json' });
  const dashboardPage = await gotoDashboardPage(dashboard);
  const panel = dashboardPage.getPanelByTitle('5000 events').locator;
  await expect(panel.getByTestId('lanes')).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    return (await cdp.send('Runtime.getHeapUsage')).usedSize;
  };
  const refresh = async (times: number) => {
    for (let i = 0; i < times; i++) {
      await dashboardPage.refreshDashboard();
      await expect(panel.getByTestId('lanes')).toBeVisible();
    }
  };
  await refresh(20);
  const after20 = await heap();
  await refresh(40);
  const after60 = await heap();
  await refresh(40);
  const after100 = await heap();
  console.log(
    `heap after 20, 60 and 100 refreshes: ${[after20, after60, after100].map((b) => (b / 1e6).toFixed(1)).join(', ')} MB`
  );
  // Measured: 52.8, 53.1 and 53.1 MB on Grafana 12.4. A leak of the panel would keep thousands of glyphs per refresh.
  expect(after100 - after20).toBeLessThan(5e6);
});
