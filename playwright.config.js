import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.js",
  fullyParallel: false,
  workers: 1,
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    viewport: { width: 1440, height: 900 },
    reducedMotion: "reduce",
  },
  projects: [
    { name: "fly-lab", testMatch: "fly-lab.spec.js", use: { baseURL: "http://127.0.0.1:4184" } },
    { name: "archive", testMatch: /\b(atlas|habitat|training)\.spec\.js$/, use: { baseURL: "http://127.0.0.1:4185" } },
  ],
  webServer: [
    {
      command: "vite preview --host 127.0.0.1 --port 4184 --strictPort",
      url: "http://127.0.0.1:4184",
    },
    {
      command: "vite preview --mode archive --host 127.0.0.1 --port 4185 --strictPort",
      url: "http://127.0.0.1:4185",
    },
  ],
});
