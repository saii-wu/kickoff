import { defineConfig } from '@playwright/test';

// The phone sizes from the brief, in both engines the audience will use (Safari and Chrome families).
const sizes = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 430, height: 932 },
];
const browsers = ['chromium', 'webkit'] as const;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: { baseURL: process.env.DECK_URL ?? 'http://127.0.0.1:4173/' },
  // DECK_URL points the same tests at the deployed page instead of the local copy.
  webServer: process.env.DECK_URL
    ? undefined
    : { command: 'node scripts/serve.mjs', url: 'http://127.0.0.1:4173/', reuseExistingServer: !process.env.CI },
  projects: browsers.flatMap((browserName) =>
    sizes.map((viewport) => ({
      name: `${browserName}-${viewport.width}x${viewport.height}`,
      use: { browserName, viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    })),
  ),
});
