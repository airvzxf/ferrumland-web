// The site is served by `wrangler pages dev`, which applies src/_headers,
// src/_redirects and src/404.html like Cloudflare Pages does in production, so
// what the Content-Security-Policy would block also fails here.
//
//   PORT           Port of the local server (default 8790).
//   CHROMIUM_PATH  An installed Chromium, instead of the one that
//                  `npx playwright install chromium` downloads.

import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT || 8790);
const baseURL = `http://127.0.0.1:${port}`;
const launchOptions = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};

export default defineConfig({
  testDir: "tests",
  timeout: 15_000,
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],
  use: { baseURL, trace: "retain-on-failure", launchOptions },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], launchOptions } },
    { name: "phone", testMatch: /pages\.spec/, use: { ...devices["Pixel 7"], launchOptions } },
  ],
  webServer: {
    command: `npx wrangler pages dev src --ip 127.0.0.1 --port ${port}`,
    url: `${baseURL}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { WRANGLER_SEND_METRICS: "false" },
  },
});
