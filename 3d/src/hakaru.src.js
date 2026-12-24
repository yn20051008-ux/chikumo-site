// chikumo.jp/?stats の時だけ読む: 入口と島の速さの数を画面に出し、部分を1つずつ外して、何が重いかを自分で比べる(約40秒)。
// 頁の見た目も動きも変えない ── 外すのは比べている間だけで、終わったら元へ戻す。どこへも送らない(写真1枚で読めるように、画面へ出すだけ)。
// ■ 作り直し: npx esbuild@0.28 3d/src/hakaru.src.js --bundle --minify --format=esm --target=es2019 --outfile=3d/hakaru.js
const matsu = ms => new Promise(ok => setTimeout(ok, ms));
const koma = () => new Promise(ok => requestAnimationFrame(ok));
const naka = (a, k) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(b.length * k))] : 0; };

export async function hakaru(api) {
  const box = document.createElement('div'), kai = api.stats;
  box.style.cssText = 'position:fixed;left:8px;right:8px;top:calc(env(safe-area-inset-top,0px) + 8px);z-index:99;padding:10px 12px;border-radius:14px;background:#fffffff2;color:#2b2140;font:13px/1.45 -apple-system,system-ui,sans-serif;box-shadow:0 4px 18px #0003;pointer-events:none;white-space:pre-wrap';
  document.body.appendChild(box);
  const gyo = [], dasu = ue => { box.textContent = ue + '\n' + gyo.join('\n'); };
  const frame = () => document.querySelector('[data-chikumo3d] iframe');
  dasu('はかる用意をしています…');
  for (let i = 0; i < 300 && !(api.mode === '3d' && kai.first3d != null); i++) { if (api.mode !== '3d' || kai.shima) break; await matsu(100); }
  const el = frame(), w = el && el.contentWindow, S = w && w.__shima, cv = w && w.document.getElementById('glc'), gl = cv && cv.getContext('webgl');
  const ua = navigator.userAgent, os = (/Version\/(\d+\.\d+)/.exec(ua) || /OS (\d+[_.]\d+)/.exec(ua) || /Android (\d+)/.exec(ua) || /(Mac OS X|Windows)/.exec(ua) || ['', '?'])[1].replace('_', '.');
  gyo.push(`画面 ${innerWidth}×${innerHeight}・倍率 ${devicePixelRatio}・版 ${os}`);
  if (!gl || !S || kai.first3d == null) { gyo.push(`3Dは出ていません(${kai.shima || api.mode})`, ...kai.errors.slice(0, 3)); dasu('この画面の写真をとってください'); return; }
  gyo.push(`最初の絵 ${(kai.firstPoster / 1000).toFixed(1)}秒・3Dが動くまで ${(kai.first3d / 1000).toFixed(1)}秒`);
  // 数える口: 描く板へ渡す呼びを包む(この頁を開いている間だけ)
  const X = gl.getExtension('ANGLE_instanced_arrays'); let hazusu = '', ima = null, soto = false, mato = null;
  const shurui = p => p.hpK || (p.hpK = gl.getUniformLocation(p, 'uSeaHz') || gl.getUniformLocation(p, 'uPw') ? 'umi' : gl.getUniformLocation(p, 'uWk') ? 'kusa' : 'hoka');
  const tsutsumu = (o, k, f) => { const q = o[k]; o[k] = function (...a) { return f(a) ? undefined : q.apply(this, a); }; };
  // 'eda' ＝ 画面を描いている途中で、別の小さい絵(さざ波・底の光・影)へ描きに行くのをやめる(絵は前のコマの物を使う)
  tsutsumu(gl, 'useProgram', a => { ima = a[0]; }); let gamen = false;
  const bind = gl.bindFramebuffer; gl.bindFramebuffer = function (t, f) { mato = f; soto = !!f && gamen && hazusu === 'eda'; return soto ? undefined : bind.call(this, t, f); };
  const suteru = tane => a => soto || (tane && ima && hazusu === shurui(ima) && (tane === 'I' || hazusu === 'umi'));
  tsutsumu(gl, 'viewport', () => soto); tsutsumu(gl, 'clear', () => soto);
  for (const k of ['drawElements', 'drawArrays']) tsutsumu(gl, k, a => { if (suteru('E')(a)) return true; if (!mato) gamen = true; return false; });
  for (const k of ['drawElementsInstancedANGLE', 'drawArraysInstancedANGLE']) tsutsumu(X, k, suteru('I'));
  const px = new Uint8Array(4), egaku = w.render; let machi = null, yomu = false, last = 0, dts = [];
  w.render = function () {
    const t = performance.now(); if (last) dts.push(t - last); last = t; gamen = false; egaku();
    if (yomu && t - yomu > 200) { yomu = t; const r = new Uint8Array(cv.width * 4); for (const y of [44, innerHeight]) gl.readPixels(0, Math.max(0, cv.height - y * cv.height / innerHeight | 0), cv.width, 1, gl.RGBA, gl.UNSIGNED_BYTE, r); }
    if (machi) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); machi.push(performance.now() - t); }
  };
  const moto = Object.getOwnPropertyDescriptor(w, 'devicePixelRatio');
  const bai = n => { Object.defineProperty(w, 'devicePixelRatio', n ? { configurable: true, value: n } : moto); w.dispatchEvent(new Event('resize')); };
  // 見る所: 入口からこっこのそばまでを、4秒で行って戻る(どれも同じ道・同じ時間)
  let michi = true, michiAt = 0; const owari = { v: false };
  (async () => { while (!owari.v) { if (michi) api.setProgress((12 + 98 * (0.5 - 0.5 * Math.cos((performance.now() - michiAt) / 4000 * 2 * Math.PI))) / 700); await koma(); } })();
  michiAt = performance.now();
  for (let i = 0; i < 200 && !(i > 50 && S.coma > 260 && kai.loaded.length); i++) await matsu(100);   // 先の部屋の読み込みと、影の仕上げ(初めの約220コマ)が終わるまで
  const narabi = [['そのまま', ''], ['描く板を半分に', 'ita'], ['草とヤシなし', 'kusa'], ['海なし', 'umi'], ['とちゅうの別の絵なし', 'eda'], ['前の、色の読み取りあり', 'iro'], ['そのまま(もう一度)', ''], ['止まったまま', 'tomaru']];
  gyo.push('', '1コマのミリ秒(16.7 で1秒60コマ)', '　　　　　まんなか / 遅い1割 / 描き終わり');
  const kazu = {}, ita = {};
  for (let i = 0; i < narabi.length; i++) {
    const [na, k] = narabi[i];
    dasu(`はかっています ${i + 1}/${narabi.length} さわらずに待ってください`);
    if (k === 'ita') bai(Math.min(devicePixelRatio, 2) / 2);
    if (k === 'iro') yomu = 1;
    if (k === 'tomaru') { michi = false; api.setProgress(0); await matsu(1500); }
    hazusu = ['kusa', 'umi', 'eda'].includes(k) ? k : '';
    await matsu(400); michiAt = performance.now(); last = 0; dts = [];
    await matsu(4000); const d = dts;
    machi = []; while (machi.length < 12) await koma(); const b = machi; machi = null;
    ita[k] = ita[k] || `${cv.width}×${cv.height}`; if (k === 'ita') bai(0); yomu = false; hazusu = '';
    kazu[na] = [naka(d, 0.5), naka(d, 0.9), naka(b, 0.5)].map(x => +x.toFixed(1));
    const [m, o, e] = kazu[na]; gyo.push(`${m.toFixed(1)} / ${o.toFixed(1)} / ${e.toFixed(1)}　${na}${k === 'ita' ? '(' + ita.ita + ')' : ''}`);
  }
  owari.v = true; await koma(); api.setProgress(null);
  const [lvl, dan, karui, cut, W, H] = S.omosa();
  // 数を信じてよいかの見分け: 初めと終わりの「そのまま」が近い(差15%以内)・描く板が、比べる前の大きさへ戻っている・半分の時は本当に半分
  const [a, b] = [kazu['そのまま'], kazu['そのまま(もう一度)']], hiraki = Math.max(...[0, 2].map(q => Math.abs(a[q] - b[q]) / Math.max(1, Math.min(a[q], b[q]))));
  const hen = [];
  if (hiraki > 0.15) hen.push(`初めと終わりの差 ${Math.round(hiraki * 100)}%`);
  if (`${W}×${H}` !== ita['']) hen.push('描く板が戻っていない');
  if (Math.abs(parseInt(ita.ita) / parseInt(ita['']) - 0.5) > 0.02) hen.push('板が半分になっていない');
  gyo.push('', hen.length ? '数が安定していません(' + hen.join('・') + ')' : '数は安定しています');
  gyo.push(`描く板 ${W}×${H}・光線 ${lvl.toFixed(2)}・島の段 ${dan}・板の倍 ${cut}${karui ? '・軽い空と海' : ''}`, ...(kai.errors.length ? ['誤り ' + kai.errors[0].slice(0, 80)] : []));
  dasu('おわりました。この画面の写真をとってください');
  kai.hakatta = kazu;
}
