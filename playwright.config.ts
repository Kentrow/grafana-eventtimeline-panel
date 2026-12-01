import type { PluginOptions } from '@grafana/plugin-e2e';
import { defineConfig } from '@playwright/test';
import baseConfig from './.config/playwright.config';

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig<PluginOptions>(baseConfig, {
  // A dashboard can take more than the default 5 s to load on a busy machine or CI runner.
  expect: { timeout: 15_000 },
  use: { ...baseConfig.use, screenshot: 'only-on-failure' },
});
