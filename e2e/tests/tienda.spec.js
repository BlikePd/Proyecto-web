import { test, expect } from "@playwright/test"

async function iniciarSesion(page, correo, password) {
  await page.goto("/login")
  await page.getByLabel("Correo").fill(correo)
  await page.getByLabel("Contraseña", { exact: true }).fill(password)
  await page.locator("form").getByRole("button", { name: "Iniciar sesión" }).click()
}

test.describe("Catálogo", () => {
  test("la portada muestra el catálogo con los productos iniciales", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByRole("heading", { name: "Equipa la próxima aventura." })).toBeVisible()
    await expect(page.getByLabel("Ver detalles de Manual del Jugador")).toBeVisible()
    await expect(page.getByLabel("Ver detalles de Miniatura de dragón rojo")).toBeVisible()
  })

  test("el buscador filtra los productos al escribir", async ({ page }) => {
    await page.goto("/")
    await page.getByPlaceholder("Buscar productos...").fill("dragón")
    await expect(page.getByLabel("Ver detalles de Miniatura de dragón rojo")).toBeVisible()
    await expect(page.getByLabel("Ver detalles de Manual del Jugador")).toHaveCount(0)
  })

  test("la ficha de producto muestra precio y existencias", async ({ page }) => {
    await page.goto("/")
    await page.getByLabel("Ver detalles de Set de dados arcanos").click()
    await expect(page).toHaveURL(/\/producto\/3/)
    await expect(page.getByRole("heading", { name: "Set de dados arcanos" })).toBeVisible()
    await expect(page.getByText("25 disponibles")).toBeVisible()
  })
})

test.describe("Compra", () => {
  test("un cliente agrega un producto al carrito y llega al checkout", async ({ page }) => {
    await iniciarSesion(page, "cliente@questmerchant.com", "123456")
    await expect(page).toHaveURL(/\/$/)

    await page.goto("/producto/1")
    await page.getByRole("button", { name: "Agregar al carrito" }).click()
    await expect(page.getByText("Agregado al carrito")).toBeVisible()

    await page.goto("/carrito")
    await expect(page.getByText("Manual del Jugador").first()).toBeVisible()
    await expect(page.getByText("Total a pagar")).toBeVisible()

    await page.getByRole("button", { name: "Comprar seleccionados" }).click()
    await expect(page).toHaveURL(/\/checkout/)
  })

  test("el carrito pide iniciar sesión a un visitante", async ({ page }) => {
    await page.goto("/carrito")
    await expect(page.getByText("Inicia sesión para consultar tu carrito.")).toBeVisible()
  })

  test("con contraseña incorrecta no se inicia sesión", async ({ page }) => {
    await iniciarSesion(page, "cliente@questmerchant.com", "incorrecta")
    await expect(page.getByText("Correo o contraseña incorrectos")).toBeVisible()
    await expect(page).toHaveURL(/\/login/)
  })
})

test.describe("Administración", () => {
  test("el administrador entra al panel y ve el Dashboard", async ({ page }) => {
    await iniciarSesion(page, "admin@questmerchant.com", "admin123")
    await expect(page).toHaveURL(/\/admin/)
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible()
  })

  test("un cliente no ve el Dashboard de administración", async ({ page }) => {
    await iniciarSesion(page, "cliente@questmerchant.com", "123456")
    await expect(page).toHaveURL(/\/$/)
    await page.goto("/admin")
    await expect(page.getByRole("heading", { name: "Dashboard" })).toHaveCount(0)
  })
})

test.describe("Idiomas y PWA", () => {
  test("la versión en inglés cambia textos y el atributo lang", async ({ page }) => {
    await page.goto("/en/")
    await expect(page.locator("html")).toHaveAttribute("lang", "en")
    await expect(page.getByRole("heading", { name: "Gear up for your next adventure." })).toBeVisible()
  })

  test("el manifiesto de la PWA está disponible", async ({ request }) => {
    const respuesta = await request.get("/manifest.webmanifest")
    expect(respuesta.ok()).toBeTruthy()
    const manifiesto = await respuesta.json()
    expect(manifiesto.display).toBe("standalone")
  })

  test("sin MongoDB ni Gemini configurados no aparece el botón del asistente", async ({ page }) => {
    await page.goto("/")
    await expect(page.getByLabel("Ver detalles de Manual del Jugador")).toBeVisible()
    await expect(page.getByRole("button", { name: "Pregúntale al mercader" })).toHaveCount(0)
  })

  test("el servidor responde /health", async ({ request }) => {
    const respuesta = await request.get("/health")
    expect(await respuesta.json()).toEqual({ ok: true })
  })
})
