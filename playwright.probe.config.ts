import { defineConfig, devices } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  timeout: 120000,
  use: {
    baseURL: "http://localhost:8080",
    headless: true,
    storageState: "e2e/.auth/storageState.json",
  },
  projects: [{ name: "p", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev -- --port 8080 --strictPort",
    url: "http://localhost:8080",
    reuseExistingServer: true,
    timeout: 240000,
  },
});
