import { defineConfig, devices } from "@playwright/test";

// Expects the mock hub to check or simulate this game, see README.md.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: true,
  timeout: 120_000,
  // The pipeline draws without a graphics card, and its computers differ a lot
  // in speed. Recording every test would cost it another third of its time.
  retries: process.env["CI"] ? 1 : 0,
  use: { baseURL: "http://localhost:8081", trace: "on-first-retry" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
