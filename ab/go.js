// 中継の頁(chikumo.jp/go?from=instagram|youtube)。Instagram のプロフィール・YouTube の説明欄のリンクの先。
// ・来た元を1回だけ数えて(e=go)、待たずに App Store へ移る。押す回数は増やさない
// ・数えはサーバーの来た元の箱だけに入る(比べの数・頁の 見た/押した には入らない ── tatoru-ios の CloudEdge/site-ab.js)
// ・送るのは 決めた4つの語のどれか だけ。無い・違う値なら数えない(移るのは同じ)。覚えない・クッキーを使わない
// ・数えが届かなくても・遅れても、移るのは止めない(sendBeacon は頁を離れても送られる。無ければ keepalive)
// ・数えるのは https://chikumo.jp からだけ(試しの場・手元からは送らない)
(() => {
  const STORE = 'https://apps.apple.com/app/id6797687954';
  const COUNT_URL = 'https://api-tatoe.chikumo.jp/v1/site/count';
  const COUNT_ORIGIN = 'https://chikumo.jp';
  const FROMS = ['youtube', 'instagram', 'search', 'direct'];
  try {
    const from = new URLSearchParams(location.search).get('from');
    if (FROMS.includes(from) && location.origin === COUNT_ORIGIN) {
      const url = `${COUNT_URL}?t=base&v=a&e=go&r=${from}`;
      if (!(navigator.sendBeacon && navigator.sendBeacon(url))) {
        fetch(url, { method: 'POST', keepalive: true, mode: 'no-cors', credentials: 'omit' }).catch(() => {});
      }
    }
  } catch { /* 数えられなくても移る */ }
  location.replace(STORE);
})();
