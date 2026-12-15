// Pruebas E2E de Quest Merchant: la app completa (front Astro + back GraphQL)
// en un solo proceso, igual que en Render.
//
// Antes de correrlas:
//   1. npm run build            (en la raíz: compila el front)
//   2. TEST_DATABASE_URL=postgresql://.../quest_merchant_test
//   3. cd e2e && npm ci && npx playwright install chromium && npm test
import { defineConfig, devices } from "@playwright/test"

const PORT = Number(process.env.E2E_PORT || 4100)
const baseURL = `http://127.0.0.1:${PORT}`

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.js",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    // El Service Worker de la PWA podría servir páginas de caché entre pruebas.
    serviceWorkers: "block",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "es-MX"
  },
  projects: [
    { name: "escritorio", use: { ...devices["Desktop Chrome"] } },
    { name: "movil", use: { ...devices["Pixel 7"] } }
  ],
  webServer: {
    command: "node back/src/server.js",
    cwd: "..",
    url: `${baseURL}/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: {
      PORT: String(PORT),
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? "",
      JWT_SECRET: "secreto-e2e",
      FRONTEND_URL: baseURL,
      NODE_ENV: "test",
      // Las E2E inician sesión muchas veces desde 127.0.0.1 (dos dispositivos y reintentos).
      AUTH_LOGIN_MAX: "200"
    }
  }
})
