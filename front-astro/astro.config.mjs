// @ts-check
import { defineConfig } from "astro/config"
import react from "@astrojs/react"

import node from "@astrojs/node";

import tailwindcss from "@tailwindcss/vite";

import AstroPWA from "@vite-pwa/astro";

export default defineConfig({
  output: "server",
  // i18n de Astro: español por defecto (sin prefijo) e inglés en /en/
  i18n: {
    defaultLocale: "es",
    locales: ["es", "en"],
    routing: {
      prefixDefaultLocale: false
    }
  },
  integrations: [
    react(),
    AstroPWA({
      strategies: "injectManifest", // Service Worker propio: src/sw.js
      srcDir: "src",
      filename: "sw.js",
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg", "favicon.ico", "icons/apple-touch-icon.png"],
      manifest: {
        id: "/",
        name: "Quest Merchant | Tienda de juegos de rol",
        short_name: "Quest Merchant",
        description:
          "Manuales, dados, miniaturas y accesorios para tus aventuras de rol.",
        lang: "es",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "any", // P12: la PWA instalada también gira a horizontal
        // Tokens de diseño (src/styles/styles.css): --accent y --bg
        theme_color: "#7389c3",
        background_color: "#e9f0f9",
        categories: ["shopping", "games"],
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
        ]
      },
      injectManifest: {
        // Archivos compilados que se guardan en el precache (shell).
        globPatterns: ["**/*.{js,css,svg,png,ico,woff2,webmanifest}"],
        globIgnores: ["**/images/**", "**/avatars/**"]
      },
      devOptions: { enabled: true, navigateFallbackAllowlist: [/^\//] }
    })
  ],
  adapter: node({ mode: "middleware" }),

  vite: {
    plugins: [tailwindcss()]
  }
})