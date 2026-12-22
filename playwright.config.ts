import { defineConfig } from "@playwright/test";

const gpu = { channel: "chrome", launchOptions: { args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] } };

export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  timeout: 45_000,
  workers: 3,
  fullyParallel: true,
  reporter: "line",
  use: { baseURL: "http://127.0.0.1:4322", ...gpu },
  projects: [
    { name: "desktop", use: { viewport: { width: 1440, height: 810 } }, testIgnore: /phone|still/ },
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, testMatch: /phone/ },
    { name: "still", use: { viewport: { width: 1280, height: 800 } }, testMatch: /still/ },
  ],
  webServer: { command: "npx astro preview --host 127.0.0.1 --port 4322", url: "http://127.0.0.1:4322", reuseExistingServer: true },
});
