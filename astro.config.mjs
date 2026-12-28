import { defineConfig } from "astro/config";

// sitemap.xml needs full addresses. Vercel names the domain itself; elsewhere set SITE_URL.
const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export default defineConfig({
  site: process.env.SITE_URL ?? (domain ? `https://${domain}` : "http://127.0.0.1:4322"),
  output: "static",
  devToolbar: { enabled: false },
  vite: { build: { chunkSizeWarningLimit: 900 } },
});
