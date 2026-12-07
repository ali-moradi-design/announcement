/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { visualizer } from "rollup-plugin-visualizer";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: false,
      includeAssets: ["favicon.svg", "apple-touch-icon.png"],
      manifest: {
        name: "Announcement Publishing Workspace",
        short_name: "Announcements",
        description: "Publish prepared announcements and follow their publication status.",
        theme_color: "#0f172a",
        background_color: "#f8fafc",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
          { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        // Only the static app shell is cached. Publication data never passes
        // through the service worker: it comes from the in-page service client.
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        cleanupOutdatedCaches: true,
      },
    }),
    // `pnpm analyze` writes an interactive treemap of the bundle.
    mode === "analyze" &&
      visualizer({ filename: ".analyze/bundle-stats.html", gzipSize: true, brotliSize: true }),
  ],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      // The supplied mocks are not our code; entry points and test helpers are not logic.
      exclude: [
        "src/shared/api/mocks/**",
        "src/test/**",
        "src/app/main.tsx",
        "**/*.test.{ts,tsx}",
        "**/index.ts",
      ],
      reporter: ["text", "html"],
      thresholds: { lines: 90, statements: 85, functions: 85, branches: 75 },
    },
  },
}));
