import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const COUNCIL_ORIGIN = 'https://www.renfrewshire.gov.uk';

// The council sends no Access-Control-Allow-Origin header, so the browser can
// never call it directly. Everything goes through /council/* on our own origin.
// This dev proxy is the local equivalent of docker/nginx.conf, netlify.toml
// and vercel.json — all four map the same path to the same upstream.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/council': {
        target: COUNCIL_ORIGIN,
        changeOrigin: true,
        secure: true,
        rewrite: (path) => path.replace(/^\/council/, ''),
        // An unrecognised postcode redirects to the council's search page.
        // Resolve that here so the browser is never handed a cross-origin
        // Location it would be blocked from following.
        followRedirects: true,
        configure: (proxy) => {
          // Drupal sends `Link: <…>; rel="preload"` for its own fonts. Forwarded
          // as-is, the browser resolves that relative path against our origin
          // and fetches a file that isn't there. Mirrored in docker/nginx.conf.
          proxy.on('proxyRes', (proxyRes) => {
            delete proxyRes.headers['link'];
          });
        },
      },
    },
  },
});
