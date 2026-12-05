import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { loadEnv, type Plugin } from 'vite'
import { defineConfig } from 'vitest/config'

/** Content Security Policy and absolute share-image URL, filled in at build time from the env. */
function html(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const supabase = env.VITE_SUPABASE_URL ? new URL(env.VITE_SUPABASE_URL).origin : ''
  const analytics = env.VITE_ANALYTICS_DOMAIN ? 'https://plausible.io' : ''
  const site = env.VITE_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')
  const policy = [
    "default-src 'self'",
    `script-src 'self' ${analytics}`,
    "style-src 'self' 'unsafe-inline'", // Radix and the consent banner set inline styles
    "img-src 'self' data: blob:",
    "font-src 'self'", // fonts are self-hosted: no Google Fonts
    `connect-src 'self' ${supabase} ${supabase.replace(/^https:/, 'wss:')} ${analytics}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "manifest-src 'self'",
  ].map((d) => d.replace(/\s+/g, ' ').trim()).join('; ')
  return {
    name: 'footnote-html',
    transformIndexHtml: {
      order: 'pre',
      handler: (page, ctx) =>
        page
          // The dev server injects inline scripts for hot reload, so the policy applies to builds only.
          .replace(/\s*<meta http-equiv="Content-Security-Policy" content="__CSP__" \/>/, (m) => (ctx.server ? '' : m.replace('__CSP__', policy)))
          .replaceAll('__SITE_URL__', site),
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), html(mode)],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.ts'], environment: 'node' },
}))
