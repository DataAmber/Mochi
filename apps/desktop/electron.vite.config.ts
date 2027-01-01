import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';

const developmentContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' http://127.0.0.1:5173",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self' http://127.0.0.1:5173 ws://127.0.0.1:5173",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
].join('; ');

const productionContentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-src 'none'",
].join('; ');

const cspMarker = '<!-- mochi-content-security-policy -->';

export const contentSecurityPolicyPlugin = {
  name: 'mochi-content-security-policy',
  transformIndexHtml: {
    order: 'pre' as const,
    handler(html: string, context: { server?: unknown }) {
      if (!html.includes(cspMarker)) {
        throw new Error('Renderer HTML is missing its CSP insertion marker');
      }

      const policy = context.server
        ? undefined
        : productionContentSecurityPolicy;

      if (!policy) {
        return html.replace(cspMarker, '');
      }

      const metaTag = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
      return html.replace(cspMarker, metaTag);
    },
  },
};

export const rendererServerConfig = {
  host: '127.0.0.1',
  port: 5173,
  strictPort: true,
  headers: {
    'Content-Security-Policy': developmentContentSecurityPolicy,
  },
};

export default defineConfig({
  main: {
    build: {
      externalizeDeps: {
        exclude: ['@mochi/contracts'],
      },
    },
  },
  preload: {
    build: {
      externalizeDeps: false,
      rollupOptions: {
        output: {
          format: 'cjs',
          entryFileNames: '[name].cjs',
          inlineDynamicImports: true,
        },
      },
    },
  },
  renderer: {
    plugins: [react(), contentSecurityPolicyPlugin],
    server: rendererServerConfig,
  },
});
