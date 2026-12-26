// ファイルを変更して公開するときは、必ず VERSION を上げる（上げないと端末に届かない）
const VERSION = 'micnote-6', VENDOR = 'micnote-vendor-pdfjs-4.10.38', INBOX = 'micnote-inbox';
const FILES = ['./', 'style.css', 'config.js', 'ui.js', 'store.js', 'google.js', 'tasks.js', 'files.js', 'viewer.js', 'office.js', 'import.js', 'app.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('micnote-') && ![VERSION, VENDOR, INBOX].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // 「共有」で届いたファイルを一時的に置き、アプリを開く
  if (e.request.method === 'POST' && u.href === new URL('share', self.registration.scope).href) {
    e.respondWith((async () => {
      try {
        const fs = (await e.request.formData()).getAll('files').filter(f => f instanceof File), c = await caches.open(INBOX);
        await Promise.all(fs.map(f => c.put('inbox/' + crypto.randomUUID(), new Response(f, { headers: { 'x-name': encodeURIComponent(f.name), 'content-type': f.type || 'application/octet-stream' } }))));
        return Response.redirect('./?shared=1', 303);
      } catch { return Response.redirect('./?shared=0', 303); }
    })());
    return;
  }
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  // PDF表示の部品は大きいので、初めて使ったときに保存する
  if (u.pathname.includes('/vendor/')) {
    e.respondWith(caches.open(VENDOR).then(async c => await c.match(e.request) || fetch(e.request).then(r => { if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; })));
    return;
  }
  const key = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(VERSION).then(c => c.match(key)).then(r => r || fetch(e.request)));
});
