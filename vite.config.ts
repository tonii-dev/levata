import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';

/** Service worker con l'elenco esatto dei file: l'app si apre senza internet. */
function offline(): Plugin {
  return {
    name: 'offline', apply: 'build',
    generateBundle(_, pacco) {
      const nomi = Object.keys(pacco).filter((f) => /\.(js|css|woff2|html)$/.test(f) && !/index\.esm|fotocamera|ponyfill|italic|-ext-|vietnamese|cyrillic|greek|extra-wght/.test(f));
      const fissi = ['listino.json', 'app.webmanifest', 'icona.svg', 'icona-192.png'];
      const h = createHash('sha256');
      for (const f of nomi.sort()) { const x = pacco[f]!; h.update(f).update(x.type === 'chunk' ? x.code : x.source); }
      for (const f of fissi) h.update(readFileSync('public/' + f));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: `const V = 'levata-${h.digest('hex').slice(0, 12)}', FILE = ${JSON.stringify(['./', ...nomi.filter((f) => f !== 'index.html'), ...fissi])};
self.addEventListener('install', (e) => e.waitUntil(caches.open(V).then((c) => c.addAll(FILE.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('levata-') && x !== V).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') { e.respondWith(caches.match('./', { cacheName: V, ignoreVary: true }).then((r) => r || fetch(e.request))); return; }
  e.respondWith(caches.match(e.request, { ignoreVary: true }).then((r) => r || fetch(e.request).then((n) => { if (n.ok && u.pathname.includes('/assets/')) { const c = n.clone(); caches.open(V).then((x) => x.put(e.request, c)); } return n; })));
});
` });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
  build: { target: 'es2022' },
  server: { host: '127.0.0.1', port: 8124, strictPort: true },
  preview: { host: '127.0.0.1', port: 8125, strictPort: true },
  test: { include: ['test/*.test.ts'] },
} as Parameters<typeof defineConfig>[0]);
