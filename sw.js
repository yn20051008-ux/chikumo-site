/* 前のサイトが入れた Service Worker を外すための sw.js(2026-12-10 作り直し)。
   前の sw.js は開いた頁を端末に溜めて先に返していた。ブラウザが sw.js の更新を見つけるとこれに替わり、
   溜めた物を全部消して自分の登録を外し、開いている頁を読み直す(今のサイトは Service Worker を登録しない)。 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
