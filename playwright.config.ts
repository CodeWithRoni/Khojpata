import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e', timeout: 90000, workers: 3, reporter: 'list',
  use: { baseURL: 'http://localhost:4173', viewport: { width: 390, height: 844 }, locale: 'bn-BD', timezoneId: 'Asia/Dhaka', acceptDownloads: true, contextOptions: { reducedMotion: 'reduce' }, launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {} },
  webServer: { command: 'npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: true },
})
