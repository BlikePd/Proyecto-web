import { execFileSync } from "node:child_process"
import { existsSync } from "node:fs"
import { fileURLToPath } from "node:url"

const raiz = fileURLToPath(new URL("..", import.meta.url))

export default function globalSetup() {
  if (!process.env.TEST_DATABASE_URL) {
    throw new Error("Define TEST_DATABASE_URL (base cuyo nombre contenga \"test\") para correr las E2E")
  }
  if (!existsSync(`${raiz}front-astro/dist/server/entry.mjs`)) {
    throw new Error("Compila el front primero: npm run build (en la raíz del proyecto)")
  }
  execFileSync(process.execPath, ["back/scripts/reset-test-db.js"], {
    cwd: raiz,
    stdio: "inherit",
    env: process.env
  })
}
