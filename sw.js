// VERSION と FILES は release.mjs が書き換える。手で直さない
const VERSION = 'micnote-7', VENDOR = 'micnote-vendor-pdfjs-4.10.38', INBOX = 'micnote-inbox';
const FILES = {
  'index.html': '71fb2f56b5db4009eb71c862c41c131ec20f87edb876a3614cd1757b2bd3422e',
  'style.css': '279c828f0e2e43f77de926ba749ded23ccdddae6002751c65a7243ef91d129ec',
  'manifest.webmanifest': 'd704c6069c33d44d70347c0c350efb5c3caf600ebaf65f63b6855708b106eb5c',
  'app.js': 'ada2126af876321b6ae56133ddeff723b098079bb40872b6150114c09ea05a34',
  'config.js': 'fd8d405c6b976c5492d7dd5c8aef816ef3483c7e84eb260bca247b7dbf87f249',
  'files.js': '948cfa87e7f8c664bd0741b3907eaad03512a2a465c5709c1a210990db0e594f',
  'google.js': '2238b1d4120aa16f5674a2d84cead1ec9f2620df311c84b5c4c729c1d7d8c528',
  'import.js': '325370f516bfb52caa92af5e1e98d765a6255ac4c9311d6ca7f4009eaac7a3f3',
  'office.js': '834ef723960c8cb45248c009c4a2d9f51bec10998ccebbe22fbe8f6fec989827',
  'store.js': '26d3241d9d4bdab11d768ac55eb97b7e4a0db035bdd8e471b327cbd2a24fb726',
  'tasks.js': '2554cf59694df994dc9ad677fc4161372070870f40f7bd6b8be06ceeac2fc20d',
  'ui.js': '8404a0e38603de4aab67916348460da8193b416c5c247a3d6328e3181978bab3',
  'viewer.js': 'eb1931616d4748644a35d3c9c47e6f52c6fb299fa16cb02664cb6a3542f1a887',
  'icons/icon-180.png': 'd564dd424de61c3280fbf57429453e69b6d90a76981ef3202b98db0a066a464a',
  'icons/icon-192.png': 'cc90166c38951131645354471657839ffd6d74e996729276015978d0ddb0a998',
  'icons/icon-512.png': '792894794fec08d3698cef5444067b7a349c9e46e22857afd1ff8d1d8fa90fc8',
  'icons/icon.svg': '832c31f39eb8dc9ae28662c357902a977eddcc0e5b30908dea5b52e2ea9edf01',
};
// 公開直後は新旧のファイルが混ざって届くことがある。指紋が全部合ったときだけ新しい版に切り替え、合わなければ今の版のまま次回やり直す
self.addEventListener('install', e => e.waitUntil((async () => {
  const got = await Promise.all(Object.entries(FILES).map(async ([f, sum]) => {
    const r = await fetch(`${f}?v=${VERSION}`, { cache: 'no-store' }); if (!r.ok) throw new Error(f);
    const b = await r.arrayBuffer(), d = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
    if (d !== sum) throw new Error('not ready: ' + f);
    return [f === 'index.html' ? './' : f, new Response(b, { headers: { 'content-type': r.headers.get('content-type') || '' } })];
  }));
  const c = await caches.open(VERSION); await Promise.all(got.map(([f, r]) => c.put(f, r))); await self.skipWaiting();
})()));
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
