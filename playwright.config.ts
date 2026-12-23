import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  use: { baseURL: "http://localhost:3000", screenshot: "only-on-failure", trace: "retain-on-failure" },
  fullyParallel: false,
  workers: 1,
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel: "chrome" } },
    { name: "mobile", use: { ...devices["Pixel 7"], channel: "chrome" } },
  ],
  webServer: [
    // Faux services météo et itinéraire : les tests ne dépendent pas d’Internet.
    { command: "node e2e/faux-services.mjs", url: "http://localhost:3999/", reuseExistingServer: true },
    {
      command: "npm run start",
      url: "http://localhost:3000",
      reuseExistingServer: true,
      timeout: 180_000,
      env: { GEOPF_URL: "http://localhost:3999", METEO_API_URL: "http://localhost:3999/meteo", VIGILANCE_URL: "http://localhost:3999/vigilance", METEOFRANCE_API_KEY: "cle-de-test", SMTP_HOST: "localhost", SMTP_PORT: "3998", EMAIL_FROM: "notifications@demo.qhse.re", CRON_SECRET: "cron-de-test", PUSH_TEST_LOCAL: "1" },
    },
  ],
});
