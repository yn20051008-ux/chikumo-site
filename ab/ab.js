// chikumo.jp の比べ(ABテストの継・線画 chikumo-renewal ④)。頁の site.js が読む。
// ・今の比べは ab/current.json の test(無ければ null)。比べがあれば、開くたびに半分ずつ A / B へ出す(覚えない)
// ・B は「違いの1か所」だけ: data-ab="<target>" の字を text に替える。形が違えば比べを出さない(A のまま・名前 base で数える)
// ・数える: 開いた(view)・App Store を押した(click)。送るのは 比べの名前・A/B・出来事・来た元(4つの語のどれか・無いこともある)だけ。届かなくても頁は動く
// ・試しの場で見る: ?ab=a / ?ab=b で A / B を指定して開ける。そのとき、と確かめ用の指定(?poster ?at ?stats)のときは数えない
// ・数えるのは countOrigins の頁(本番は https://chikumo.jp)からだけ
const root = document.documentElement;
const params = new URLSearchParams(location.search);
const forced = ['a', 'b'].includes(params.get('ab')) ? params.get('ab') : null;
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

function usable(test) {
  if (!test || typeof test !== 'object' || !NAME.test(test.name || '') || test.name === 'base') return false;
  const b = test.b;
  if (!b || typeof b !== 'object' || Object.keys(b).sort().join() !== 'target,text') return false;   // 違いは1か所だけ
  if (typeof b.text !== 'string' || !b.text.trim()) return false;
  return document.querySelectorAll(`[data-ab="${CSS.escape(String(b.target))}"]`).length === 1;
}

let config = null;
try { config = await (await fetch('/ab/current.json', { cache: 'no-cache' })).json(); } catch { config = null; }
const test = usable(config?.test) ? config.test : null;
const name = test ? test.name : 'base';
const variant = test ? (forced || (Math.random() < 0.5 ? 'a' : 'b')) : 'a';
if (test && variant === 'b') document.querySelector(`[data-ab="${CSS.escape(test.b.target)}"]`).textContent = test.b.text;
root.dataset.abVariant = variant;
root.classList.add('ab-ready');

// 来た元(タトBIの「来た元・7日」)。頁に入った時に1回だけ決め、見た・押したの両方へ同じ値を付ける。
// リンクの ?from= が4つのどれかならそれ。無ければリファラの先: YouTube / Instagram / 検索 / 空なら直接。
// それ以外のサイト(この頁の中の移動も)から来た時は付けない。覚えない(保存しない)・送るのは4つの語のどれかだけ
const FROMS = ['youtube', 'instagram', 'search', 'direct'];
function cameFrom() {
  const from = params.get('from');
  if (FROMS.includes(from)) return from;
  if (!document.referrer) return 'direct';
  let host = '';
  try { host = new URL(document.referrer).hostname.toLowerCase(); } catch { return null; }
  const on = (domain) => host === domain || host.endsWith(`.${domain}`);
  if (on('youtube.com') || on('youtu.be')) return 'youtube';
  if (on('instagram.com')) return 'instagram';
  if (/(^|\.)(google|bing|yahoo|duckduckgo)\.[a-z.]+$/.test(host)) return 'search';
  return null;
}
const source = cameFrom();

const quiet = forced || ['poster', 'at', 'stats'].some((k) => params.has(k));
const counting = !quiet && typeof config?.countUrl === 'string' && (config.countOrigins || []).includes(location.origin);
function send(event) {
  if (!counting) return;
  const url = `${config.countUrl}?t=${encodeURIComponent(name)}&v=${variant}&e=${event}${source ? `&r=${source}` : ''}`;
  try {
    if (navigator.sendBeacon && navigator.sendBeacon(url)) return;
    fetch(url, { method: 'POST', keepalive: true, mode: 'no-cors', credentials: 'omit' }).catch(() => {});
  } catch { /* 数えられなくても頁は止めない */ }
}
send('view');
document.addEventListener('click', (e) => { if (e.target.closest?.('[data-count="appstore"]')) send('click'); });
