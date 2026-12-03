// Takes the screenshots of the catalog (src/img/screenshot-*.png) from the dev stack: `npm run build`, then
// `npm run server` running for an hour or more, so that the live dashboard has alerts. 1600 x 820 px at a device scale
// of 1, in kiosk mode. Run with `node scripts/screenshots.mjs`.
import { chromium } from '@playwright/test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const GRAFANA = process.env.GRAFANA_URL ?? 'http://localhost:3000';
const IMG = join(ROOT, 'src', 'img');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 820 }, deviceScaleFactor: 1 });
const open = async (path) => {
  await page.goto(`${GRAFANA}${path}`);
  await page.waitForSelector('[data-testid="lanes"]');
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
};

// The incident story, dark, with the card of the alert.
await open('/d/event-timeline-incident-story?orgId=1&kiosk&theme=dark');
await page.getByRole('img', { name: /^WanSaturated fw-marseille,/ }).hover({ position: { x: 200, y: 6 } });
await page.waitForTimeout(400);
await page.screenshot({ path: join(IMG, 'screenshot-incident.png') });

// The same story, light, with the drawer of the degraded calls.
await open('/d/event-timeline-incident-story?orgId=1&kiosk&theme=light');
await page.getByRole('img', { name: /^Calls degraded/ }).click();
await page.mouse.move(5, 5);
await page.waitForTimeout(400);
await page.screenshot({ path: join(IMG, 'screenshot-light.png') });

// Prometheus alerts, saturations and link states of the last hour, the time series following the hovered alert.
await open('/d/event-timeline-live?orgId=1&kiosk&theme=dark&from=now-1h&to=now&refresh=');
const alerts = page.getByRole('img', { name: /^WanSaturated · fw-marseille, Alerts,/ });
const widths = await alerts.evaluateAll((glyphs) => glyphs.map((g) => g.getBoundingClientRect().width));
await alerts.nth(widths.indexOf(Math.max(...widths))).hover();
await page.waitForTimeout(600);
await page.screenshot({ path: join(IMG, 'screenshot-prometheus.png') });

await browser.close();
