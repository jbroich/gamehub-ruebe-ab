import { defineConfig, devices } from "@playwright/test";

// Expects the mock hub to check or simulate this game, see README.md.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: true,
  timeout: 120_000,
  // Recording every test would cost the pipeline another third of its time.
  use: { baseURL: "http://localhost:8081", trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
