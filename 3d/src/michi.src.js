// chikumo.jp の「画面全部の3D空間」の道(タトバースの入口と島、扉の向こうの5つの場所)。止め絵・送った量・場所・Safari の帯を受け持つ。
// 3Dを描くのは別の2つ ── ここは、どちらかが描けない時も止め絵で成り立つようにつなぐ:
//   ・入口と島 ＝ アプリの本物の島(data-shima の頁を枠に入れる)。shima.js は tatoru-ios の Scripts/site_shima/ が作る。手で直さない
//   ・部屋 ＝ ブレンダーの場面(3d/chikumo3d.js・three)。島の途中まで進んでから読む
//   ・タトベガス・タトモール・タトカフェ・タト空港 ＝ アプリの本物の場所(data-basho の頁を枠に入れる)。3d/basho/ は tatoru-ios の
//     Scripts/site_shima/tsukuru.py --basho が作る。手で直さない。本体(hon.js)は1つ、場所の本は近づいた時に1つずつ読む。カメラの道とこっこの置き場も、その中に在る
//
// ■ 載せ方(頁に置くのはこれだけ)
//   <div data-chikumo3d data-shima="/3d/shima/" data-shiki="/3d/chikumo3d.js" data-basho="/3d/basho/" data-glb="/3d/tatoverse.glb" data-draco="/3d/vendor/draco/"
//        data-posters="(場所の順に、止め絵を7枚。同じ名の -yoko.webp と .jpg も置く)" data-places="入口,島,部屋,タトベガス,タトモール,タトカフェ,タト空港" data-track="#track">
//     <img src="(1枚目の止め絵)" alt="" fetchpriority="high"></div>   ← 1枚目の絵を HTML に置くと、式より先に出る(<picture> で横長・jpg も選べる)
//   <script type="module" src="/3d/michi.js"></script>
//   ・3Dは画面の端から端まで(position: fixed・高さ 100lvh・一番奥 z-index:0)。字やボタンは z-index:1 以上で上に重ねる
//   ・Safari(iOS 26)の上下の帯(時計の帯・下の道具の帯)の中は、iOS が頁に描かせない。帯の色は「画面の上の端・下の端に触れている
//     一番手前の fixed の物の background-color」で決まる(高さが 12px 未満の物・下に隠れた物は使われない ── シミュレータで確かめた)。
//     この式が上と下に高さ16pxの帯を置き、3D(または絵)の端の色を写す(3Dの色は、送りが止まって0.3秒後に1回だけ読む ── 読むと、描き終わるまで頁が止まる)。帯は内側へ透ける(mask)ので、3Dとの継ぎ目は見えない
//     ── 字の層で帯の色を決めたいときは、上や下の端に触れる fixed の物(高さ12px以上・z-index 4 以上・背景色つき)を置く。それが一番手前になり、帯はその色になる
//   ・下へ送った量 ＝ data-track の要素(無ければ頁全体)を、どこまで送ったか(0〜1)。1つの場所は 100コマで、量は場所の数で等しく割る
//   ・頁の CSP に要る物: connect-src 'self' blob: data: / img-src 'self' blob: data: / script-src 'self' 'wasm-unsafe-eval' / worker-src 'self' blob:
// ■ 今どの場所に居るか
//   ・<html data-place="島" data-place-index="1"> が変わる / document に CustomEvent 'chikumo3d:place'(detail: {index, name})
//   ・window.chikumo3d.progress(0〜1)・.place・.places・.mode('3d' か 'poster')・.stats・.setProgress(p)(送った量を外から渡す)
// ■ 3Dが動かない端末(WebGL2 が無い)・動きを減らす設定(prefers-reduced-motion)の端末は、止め絵を画面全部に出し、場所が替わると絵を替える。
//   途中で描けなくなった時・重すぎる時も、その場所の止め絵へ戻す。3Dの端末でも、読み込みの間は止め絵が先に出る。
// ■ 作り直し: npx esbuild@0.28 3d/src/michi.src.js --bundle --minify --format=esm --target=es2019 --outfile=3d/michi.js
const FRAMES_PER_PLACE = 100;
const root = document.querySelector('[data-chikumo3d]');
const ds = root.dataset;
const yoko = innerWidth > innerHeight ? '-yoko' : '';                    // 横長の画面には、横長に撮った止め絵(同じ名に -yoko)
const posters = (ds.posters || '').split(',').filter(Boolean).map(src => src.replace(/\.webp$/, yoko + '.webp'));
const places = (ds.places || '').split(',').filter(Boolean).map((name, i) => ({ name, frame: i * FRAMES_PER_PLACE + (i ? 2 : 0) }));
const frames = Math.max(1, places.length) * FRAMES_PER_PLACE;
const ISLAND = 1;                                   // 入口(0)と島(1)は、島の枠が描く。2つの間に切れ目は無い
const HEYA = 2, GLB = 1;                            // 部屋の場所の番号と、その ブレンダーの場面の番号
const BASHO = [, , , 'vegas', 'mall', 'cafe', 'airport'];   // 部屋から先: アプリの場所の名前
const cuts = places.slice(ISLAND + 1).map((_, i) => (i + ISLAND + 1) * FRAMES_PER_PLACE), CUT_GAP = 2;   // 扉のコマ c から c+2 へ飛ぶ
const track = ds.track ? document.querySelector(ds.track) : null;
const stats = { firstPoster: null, first3d: null, glbBytes: 0, loaded: [], frameMs: 0, cpuMs: 0, pixelRatio: 0, size: '', errors: [] };
addEventListener('error', e => stats.errors.push(String(e.message)));
addEventListener('unhandledrejection', e => stats.errors.push(String(e.reason && e.reason.message || e.reason)));
const api = window.chikumo3d = { progress: 0, place: null, places, mode: 'poster', stats, setProgress: null };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

// ---------------------------------------------------------------- 一番奥の層(島・3D・絵・扉の光・帯の色)
Object.assign(root.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100lvh', zIndex: '0', overflow: 'hidden', pointerEvents: 'none' });
// 1枚目の絵は頁の HTML に <img> で置いておくと、この式が届く前に出る(置いてあればそれを使う)。2枚目からは要る時まで読まない
let edgeDirty = true;
const jpg = src => src.replace(/\.webp$/, '.jpg');   // webp を開けない古いブラウザへの控え(同じ絵・同じ名の .jpg)
const imgs = posters.map((src, i) => {
  const im = !i && root.querySelector('img') || new Image();
  im.dataset.src = src; im.decoding = 'async';
  im.addEventListener('error', () => { if (im.getAttribute('src') === src) im.src = jpg(src); });
  if (i === 0) {
    if (!im.getAttribute('src')) im.src = src;
    const mark = () => { stats.firstPoster = Math.round(performance.now()); edgeDirty = true; };
    if (im.complete && im.naturalWidth) { const e = performance.getEntriesByName(im.currentSrc || im.src)[0]; stats.firstPoster = Math.round(e ? e.responseEnd : performance.now()); }
    else { im.fetchPriority = 'high'; im.addEventListener('load', mark, { once: true }); }
  } else { im.alt = ''; im.addEventListener('load', () => { edgeDirty = true; }); }
  Object.assign(im.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', objectFit: 'cover', opacity: i ? '0' : '1', transition: 'opacity .6s ease', zIndex: '2' });
  if (!im.parentNode) root.appendChild(im);
  return im;
});
/** その場所の絵。まだ届いていなければ、届いている手前の絵(青い無地を見せない)。 */
function posterFor(k) { while (k > 0 && !(imgs[k] && imgs[k].complete && imgs[k].naturalWidth)) k--; return k; }
function needPoster(i) { const im = imgs[i]; if (im && !im.getAttribute('src')) im.src = im.dataset.src; }
const flash = document.createElement('div');   // 扉をくぐる時の光(扉の中の光の幕と同じ色)
const FLASH = [255, 247, 238];
Object.assign(flash.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', background: `rgb(${FLASH})`, opacity: '0', zIndex: '3' });
root.appendChild(flash);
// Safari の上下の帯へ写す色(上の端・下の端に触れる fixed の帯 ── 見た目は3Dの端と同じ色なので見えない)
const strips = ['top', 'bottom'].map(side => {
  const d = document.createElement('div');
  const fade = `linear-gradient(to ${side === 'top' ? 'bottom' : 'top'}, #000, transparent)`;
  Object.assign(d.style, { position: 'fixed', left: '0', right: '0', [side]: '0', height: '16px', zIndex: '3', backgroundColor: getComputedStyle(root).backgroundColor, pointerEvents: 'none', webkitMaskImage: fade, maskImage: fade });
  if (!CSS.supports('-webkit-touch-callout', 'none')) d.style.visibility = 'hidden';   // iPhone・iPad の外では、帯そのものが無い(見せると、上の端に灰色の線が出る)
  document.body.appendChild(d); return d;   // 3Dの層(root)の外に置く ── Safari は端に触れる fixed の物のうち一番手前の色を帯に使う
});
function setEdges(top, bottom, fl = 0) {
  const tint = c => c.map((v, q) => Math.round(v * (1 - fl) + FLASH[q] * fl));
  const t = `rgb(${tint(top)})`, b = `rgb(${tint(bottom)})`;
  if (strips[0].style.backgroundColor !== t) strips[0].style.backgroundColor = t;
  if (strips[1].style.backgroundColor !== b) { strips[1].style.backgroundColor = b; document.documentElement.style.backgroundColor = b; }
}
const size = () => [root.clientWidth || innerWidth, root.clientHeight || innerHeight];
function visibleBottom(h) { const v = window.visualViewport; return Math.max(1, Math.min(h, v ? v.offsetTop + v.height : innerHeight)); }
// 絵の端の色(object-fit: cover で切れた後の、画面の上の端と下の端)
const pc = document.createElement('canvas'); pc.width = 8; pc.height = 1;
const pctx = pc.getContext('2d', { willReadFrequently: true });
function posterEdges(im) {
  if (!im || !im.complete || !im.naturalWidth) return null;   // 届ききる前は、大きさだけ先に分かって中身が黒い
  const [W, H] = size();
  const s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
  const sx = (im.naturalWidth - W / s) / 2, sy = (im.naturalHeight - H / s) / 2;
  let blank = false;            // Safari は、絵をほどき終える前に写すと、何も描かれない(透明 ── そのまま使うと帯が黒くなる)
  const row = (y, sky) => {   // sky ＝ 青い所の、明るい方の半分だけ(葉でなく空の色を帯へ写す ── 島の枠と同じ)
    pctx.clearRect(0, 0, 8, 1); pctx.drawImage(im, sx, Math.min(im.naturalHeight - 2, Math.max(0, y)), W / s, 2, 0, 0, 8, 1);
    const d = pctx.getImageData(0, 0, 8, 1).data; if (!d[3]) blank = true;
    const all = [0, 1, 2, 3, 4, 5, 6, 7], ao = all.filter(i => d[i * 4 + 2] > d[i * 4 + 1]).sort((a, b) => d[b * 4 + 1] + d[b * 4 + 2] - d[a * 4 + 1] - d[a * 4 + 2]);
    const use = sky && ao.length ? ao.slice(0, Math.ceil(ao.length / 2)) : all;
    return [0, 1, 2].map(q => use.reduce((c, i) => c + d[i * 4 + q] / use.length, 0));
  };
  try { const e = [row(sy + 44 / s, true), row(sy + visibleBottom(H) / s - 3)]; return blank ? null : e; } catch (e) { return null; }
}

// 指の端末: 送る量の1目もり(--u)を、開いた時の高さで止める。アプリの中のブラウザは帯を畳むと窓の高さごと変わり、そのままでは見ている場所が隣へ動く。
// 向きや幅が変わった時・窓を大きく分けた時(高さが3割より多く変わった時)は、測り直す
if (track && matchMedia('(pointer: coarse)').matches) {
  const st = document.documentElement.style; let w = 0, h = 0;
  const hakaru = () => {
    if (innerWidth === w && Math.abs(innerHeight - h) < h * 0.3) return;
    const mae = track.getBoundingClientRect(), p = w && -mae.top / (mae.height - h);   // 測り直しても、見ている場所は同じ
    w = innerWidth; h = innerHeight; st.removeProperty('--u');
    const michi = track.getBoundingClientRect().height; st.setProperty('--u', michi / (places.length * 220) + 'px');
    if (p > 0) scrollTo(0, scrollY + track.getBoundingClientRect().top + p * (michi - h));
  };
  hakaru(); addEventListener('resize', hakaru);
}

function readProgress() {
  if (api.setProgress.manual != null) return api.setProgress.manual;
  const el = track || document.scrollingElement || document.documentElement;
  const r = track ? el.getBoundingClientRect() : { top: -el.scrollTop, height: el.scrollHeight };
  const span = Math.max(1, r.height - innerHeight);
  return Math.min(1, Math.max(0, -r.top / span));
}
api.setProgress = function (p) { api.setProgress.manual = p == null ? null : Math.min(1, Math.max(0, p)); };
api.setProgress.manual = null;

function placeAt(frame) {
  let k = 0;
  for (let i = 0; i < places.length; i++) if (frame >= places[i].frame) k = i;
  return k;
}
function announce(k, far) {
  document.documentElement.classList.toggle('susunda', far > 24);   // 送り始めたら、下の案内の1行を消す(下から来る札と重ならない)
  if (api.place && api.place.index === k) return;
  api.place = { index: k, name: places[k] ? places[k].name : String(k) };
  document.documentElement.dataset.place = api.place.name;
  document.documentElement.dataset.placeIndex = String(k);
  document.dispatchEvent(new CustomEvent('chikumo3d:place', { detail: api.place }));
}

// ---------------------------------------------------------------- 絵だけで見せる(3Dが動かない・動きを減らす)
function posterMode() {
  api.mode = 'poster';
  let shownK = -1;
  const tick = () => {
    api.progress = readProgress();
    const k = Math.min(placeAt(api.progress * frames), imgs.length - 1);
    announce(k, api.progress * frames);
    needPoster(k); needPoster(k + 1);
    const kk = posterFor(k);
    imgs.forEach((im, i) => { im.style.opacity = i === kk ? '1' : '0'; });
    if (kk !== shownK || edgeDirty) { const e = posterEdges(imgs[kk]); if (e) { setEdges(...e); edgeDirty = false; shownK = kk; } }
  };
  addEventListener('scroll', tick, { passive: true }); addEventListener('resize', () => { edgeDirty = true; tick(); });
  imgs.forEach(im => im.addEventListener('load', tick));
  tick();
}

// ---------------------------------------------------------------- 島の中のカメラの道
// v(送ったコマ) → 目 me・見る点 to・縦の画角 fy(度)。間はなめらかにつなぐ。tobira は、部屋の扉の開き(0〜1)
const KOKKO = [-10.4, 5.0, 12 * Math.PI / 180];     // こっこの立つ所と向き
const MICHI = [
  { v: 0,   me: [-9.55, 1.78, 15.60], to: [-10.30, 2.32, 5.00], fy: 36 },   // ① ヤシの下(画面の上の端は仰角 21° まで。それより上は、空の絵が鏡に折り返す所が見える)
  { v: 116, me: [-10.85, 1.40, 9.93], to: [-10.76, 0.98, 4.99], fy: 48 },   // ② こっこのそば(こっこは右、左に海と岩)
  { v: 132, me: [-9.99, 1.40, 9.94], to: [-10.76, 0.98, 5.06], fy: 48 },
  { v: 152, me: [-7.40, 2.90, 15.20], to: [-5.60, 1.10, 8.00], fy: 44 },     // 手前の岩を越えて、扉へ回る
  { v: 172, me: [-3.60, 1.70, 18.60], to: [-3.10, 1.30, 10.90], fy: 40 },    // 部屋の扉の前
  { v: 195, me: [-3.00, 1.10, 11.55], to: [-3.00, 1.10, 9.90], fy: 40 },     // 扉の枠と敷居が、画面の外へ出た所(次のコマ 196 で部屋へ)
  { v: 200, me: [-3.00, 1.10, 11.55], to: [-3.00, 1.10, 9.90], fy: 40 },
];
const TOBIRA = [171, 187];
const TSUKU = matchMedia('(pointer: coarse)').matches ? 16 : 7;   // 送った量へ追いつく強さ。指の端末は、指に付いて動くように強く(9割まで約0.13秒)
/** 途中の値。前後の傾きをそろえてつなぎ、行き過ぎない(単調な3次)。 */
function through(pick, v) {
  const n = MICHI.length;
  let i = 0; while (i < n - 2 && v >= MICHI[i + 1].v) i++;
  const a = MICHI[i], b = MICHI[i + 1], h = b.v - a.v, t = clamp((v - a.v) / h, 0, 1);
  const slope = j => (pick(MICHI[j + 1]) - pick(MICHI[j])) / (MICHI[j + 1].v - MICHI[j].v);
  const tangent = j => {
    if (j === 0) return slope(0);     // 送り始めたら、すぐ動く
    if (j === n - 1) return 0;
    const p = slope(j - 1), q = slope(j);
    return p * q <= 0 ? 0 : 2 * p * q / (p + q);
  };
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * pick(a) + (t3 - 2 * t2 + t) * h * tangent(i) + (3 * t2 - 2 * t3) * pick(b) + (t3 - t2) * h * tangent(i + 1);
}
function cameraAt(v) {
  const p = key => [0, 1, 2].map(q => through(m => m[key][q], v));
  const me = p('me'), to = p('to'), d = [0, 1, 2].map(q => me[q] - to[q]), D = Math.hypot(...d);
  return { x: to[0], y: to[1], z: to[2], D, el: Math.asin(d[1] / D), yaw: Math.atan2(d[0], d[2]) * 180 / Math.PI, fy: through(m => m.fy, v) };
}

// ---------------------------------------------------------------- 3D
function moving() {
  let island = 'loading', deep = 'none';          // 島の枠・部屋から先の式の様子: none / loading / ready / failed
  let frameEl = null, shima = null, space = null; // space ＝ chikumo3d.js の open() が返す口
  let sakiEl = null, saki = null, sakiNo = false; // 部屋から先の枠と、その口(3d/basho/)。sakiNo ＝ 描けない端末(止め絵に任せる)
  let comaAt = 0, resting = false, doorShown = null;
  const boxes = { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', border: '0' };

  function openIsland() {
    if (!ds.shima) { island = 'failed'; return; }
    frameEl = document.createElement('iframe');
    frameEl.title = ''; frameEl.tabIndex = -1; frameEl.setAttribute('aria-hidden', 'true');
    Object.assign(frameEl.style, boxes, { zIndex: '0', opacity: '0' });   // 描けるまで透明にしておく(Safari が、まだ黒い描く板の色を下の帯に使うことがある)
    frameEl.src = ds.shima;
    frameEl.addEventListener('load', () => {
      shima = frameEl && frameEl.contentWindow && frameEl.contentWindow.__shima;
      if (!shima) { closeIsland('none'); return; }
      shima.egaita = drawDoor;
    });
    frameEl.addEventListener('error', () => closeIsland('error'));
    root.insertBefore(frameEl, root.firstChild);
  }
  function closeIsland(why) {   // 島を描けない・重すぎる ── 枠ごと外して、止め絵に任せる
    if (island === 'failed') return;
    island = 'failed'; stats.shima = why; shima = null; hideDoor();
    if (frameEl) { frameEl.remove(); frameEl = null; }
    edgeDirty = true;
  }
  function openDeep() {
    deep = 'loading';
    import(ds.shiki).then(m => m.open({
      ds, stats, imgs, needPoster, zone0: GLB, kokko3: () => island === 'failed' ? null : shima ? shima.kokko : undefined,
      mount(cv) { Object.assign(cv.style, boxes, { zIndex: '1', visibility: 'hidden', transformOrigin: '0 0' }); root.insertBefore(cv, root.querySelector('picture') || imgs[0]); },
      lost() { if (space) space.canvas.remove(); space = null; deep = 'failed'; hideDoor(); edgeDirty = true; },
      size, fresh() { edgeDirty = true; },
    })).then(s => {
      if (s.canvas.getContext('webgl2').isContextLost()) { s.canvas.remove(); return; }   // 読んでいる間に描く板を失ったまま ── 絵に任せる(戻っていれば、そのまま使う)
      space = s; deep = 'ready'; edgeDirty = true;
    }).catch(err => { deep = 'failed'; stats.errors.push(String(err && err.message || err)); });
  }

  function openSaki() {
    sakiEl = document.createElement('iframe');
    sakiEl.title = ''; sakiEl.tabIndex = -1; sakiEl.setAttribute('aria-hidden', 'true');
    Object.assign(sakiEl.style, boxes, { zIndex: '0', visibility: 'hidden' });
    sakiEl.src = ds.basho;
    sakiEl.addEventListener('load', () => {
      saki = sakiEl && sakiEl.contentWindow && sakiEl.contentWindow.__basho;
      if (!saki) { closeSaki('none'); return; }
      saki.egaita = drawSaki; stats.basho = saki;
    });
    root.insertBefore(sakiEl, root.firstChild);
  }
  function closeSaki(why) {
    if (sakiNo) return;
    sakiNo = true; stats.bashoWhy = why; saki = null; if (nowK > HEYA) hideDoor();
    if (sakiEl) { sakiEl.remove(); sakiEl = null; }
    edgeDirty = true;
  }

  // 島の部屋の扉の中に、部屋の最初の画を映す。遠くでは扉に収め、近くでは画面と同じ大きさにする(着いた時に、ずれずに替わる)
  function hideDoor() {
    if (!doorShown) return;
    Object.assign(doorShown.style, { clipPath: '', transform: '', opacity: doorShown === (space && space.canvas) || doorShown === imgs[posterK] ? '1' : '0', transition: doorShown.dataset.src ? 'opacity .6s ease' : '' });
    doorShown = null;
  }
  /** 部屋から先の扉の中には、次の場所の絵(その場所の最初の画を撮った物)を映す。 */
  function drawSaki() {
    if (!saki || nowK <= HEYA) return;
    const im = imgs[nowK + 1], hole = saki.deta(BASHO[nowK]) && im ? saki.mado : null;
    saki.kakure = false;
    if (!hole || !im.naturalWidth) { hideDoor(); return; }
    if (doorShown !== im) { hideDoor(); doorShown = im; }
    if (hameru(im, hole, saki.tobira) && saki.tobira >= 0.5) saki.kakure = true;
  }
  function drawDoor() {
    const hole = shima && nowK <= ISLAND ? shima.mado : null;
    if (shima) shima.kakure = nowK > ISLAND && !resting && shima.coma > comaAt + 1;   // 部屋に居て、島は起きているだけ(幕の手前で止まった時・戻り始め): 島は見えないので描かない。戻って見える時は、同じコマで描く
    if (!hole) { hideDoor(); return; }
    needPoster(ISLAND + 1);
    const ready = space && space.has(GLB);
    const el = ready ? space.canvas : imgs[ISLAND + 1];
    if (!ready && !el.naturalWidth) return;
    if (doorShown !== el) { hideDoor(); doorShown = el; }
    if (ready) space.first(GLB, performance.now());
    if (hameru(el, hole, tobira) && ready && tobira >= 0.5 && !resting && shima.coma > comaAt + 1) shima.kakure = true;   // 扉の先が画面を全部おおった: 後ろの島は描かなくてよい
  }
  /** el を扉の開口 hole の形に切って、そこへ置く。画面を全部おおったら true。 */
  function hameru(el, hole, tobira) {
    const [W, H] = size(), [x0, y0, x1, y1] = hole.waku, r = smooth(0.55, 1, (y1 - y0) / H);
    const s0 = Math.max((x1 - x0) / W, (y1 - y0) / H), s = mix(s0, 1, r);
    const tx = mix((x0 + x1 - s0 * W) / 2, 0, r), ty = mix((y0 + y1 - s0 * H) / 2, 0, r);
    Object.assign(el.style, {
      visibility: 'visible', transition: 'none', opacity: smooth(0.05, 0.5, tobira).toFixed(3), transform: `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${s.toFixed(4)})`, transformOrigin: '0 0',
      clipPath: `polygon(${hole.kata.map(([x, y]) => `${((x - tx) / s).toFixed(1)}px ${((y - ty) / s).toFixed(1)}px`).join(',')})`,
    });
    return oou(hole.kata, W, H);
  }

  /** 画面の四隅が、全部 P(角の丸い四角・へこみ無し)の中に在るか。 */
  function oou(P, W, H) {
    const s = [[0, 0], [W, 0], [W, H], [0, H]].flatMap(([x, y]) => P.map(([a, b], i) => { const [c, d] = P[(i + 1) % P.length]; return (c - a) * (y - b) - (d - b) * (x - a); }));
    return s.every(v => v > 0) || s.every(v => v < 0);
  }

  let frame = readProgress() * frames, nowK = 0, tobira = 0, last = performance.now(), n = 0, acc = 0, cpu = 0;
  let lastSide = null, flashAt = -1e9, posterK = 0;
  let edge = null, edgeFrom = null, edgeFl = 0, edgeRead = false, stillF = -1, stillAt = 0;
  function step() {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000);
    api.progress = readProgress();
    const target = api.progress * frames;
    frame += (target - frame) * (1 - Math.exp(-dt * TSUKU));   // やわらかく追いつく(1秒のコマ数が違っても、同じ速さ)
    if (Math.abs(target - frame) < 0.01) frame = target;
    let f = frame;
    for (const c of cuts) if (f >= c - 4 && f < c + CUT_GAP) f = c + CUT_GAP;   // 枠が画面外に出たら、幕を通り越す前に次の入口へ
    const k = nowK = placeAt(f), far = Math.max(f, target);
    announce(k, f);
    // 島: 部屋へ入ったら休ませる。戻り始めたら、見える前に起こす(描けてから出す)
    if (shima && island !== 'failed') {
      if (shima.omoi) closeIsland(shima.omoi);
      else {
        const rest = k > ISLAND && !(target < f - 0.5 && target < places[ISLAND + 1].frame + 20);
        if (rest !== resting) { resting = rest; comaAt = shima.coma; }
        shima.yasumu(rest);
        tobira = clamp((f - TOBIRA[0]) / (TOBIRA[1] - TOBIRA[0]), 0, 1);
        shima.soko = visibleBottom(size()[1]);
        if (k <= ISLAND) shima.oku({ cam: cameraAt(f), kokko: KOKKO, tobira });
        if (island === 'loading' && shima.junbi) { island = 'ready'; if (stats.first3d == null) stats.first3d = Math.round(now); edgeDirty = true; }
      }
    }
    // 部屋から先: 島のこっこのそばへ進み始めたら、式と場面を読む(島の枠が描けない端末では読まない ── こっこの描き手を借りられないので、止め絵で見せる)
    if (deep === 'none' && ds.shiki && far > 40 && island !== 'failed') openDeep();
    const deepOk = k === HEYA && !!space && space.has(GLB);
    // その先: 近づいた場所の本を1つずつ読む。描くのは、そこに居る間だけ
    if (!sakiNo && ds.basho && island === 'ready' && far >= places[HEYA + 1].frame - 1.6 * FRAMES_PER_PLACE && !sakiEl) openSaki();
    if (saki) {
      if (saki.omoi) closeSaki(saki.omoi);
      else {
        if (k > HEYA) saki.yomu(BASHO[k]);
        for (let i = HEYA + 1; i < places.length; i++) if (far >= places[i].frame - 1.6 * FRAMES_PER_PLACE) saki.yomu(BASHO[i]);
        saki.soko = visibleBottom(size()[1]);
        if (k > HEYA && saki.aru(BASHO[k])) { saki.oku(BASHO[k], f - k * FRAMES_PER_PLACE); saki.yasumu(false); } else saki.yasumu(true);
      }
    }
    const sakiOk = k > HEYA && !!saki && saki.deta(BASHO[k]);
    if (sakiEl) sakiEl.style.visibility = sakiOk ? 'visible' : 'hidden';
    const ok = k <= ISLAND ? island === 'ready' && !resting && shima.coma > comaAt + 1 : k === HEYA ? deepOk : sakiOk;
    // まだ描けない場所では、その場所の絵を上に出しておく
    if (!ok) { needPoster(k); if (far > 8) needPoster(k + 1); }
    const wait = ok ? -1 : posterFor(k);
    if (k === HEYA || k > HEYA && !(sakiOk && saki.mado)) hideDoor();     // 扉に映していた絵を先に放す(部屋の3Dがまだの時は、その絵をそのまま画面全部で見せる)
    if (wait !== posterK) {
      posterK = wait;
      imgs.forEach((im, i) => { if (im !== doorShown) im.style.opacity = i === wait ? '1' : '0'; });
      edgeDirty = true;
    }
    if (frameEl) { frameEl.style.visibility = k <= ISLAND ? 'visible' : 'hidden'; if (island === 'ready') frameEl.style.opacity = '1'; }
    if (space && doorShown !== space.canvas) space.canvas.style.visibility = deepOk ? 'visible' : 'hidden';
    // 扉をくぐる光: 切り替えの瞬間だけ淡く光らせる(途中で止まっても白いまま残らない)
    const side = cuts.map(c => f > c).join();
    if (side !== lastSide) { if (lastSide != null) flashAt = now; lastSide = side; }
    const fl = 0.12 * Math.max(0, 1 - (now - flashAt) / 180);
    flash.style.opacity = fl.toFixed(3);
    if (k > ISLAND && ok && stats.first3d == null) stats.first3d = Math.round(now);
    if (deepOk) space.draw({ zone: GLB, next: GLB + 2, nextPoster: k + 1, frame: f - (HEYA - GLB) * FRAMES_PER_PLACE, dt, now });   // 次の場所の扉には、その場所の止め絵が映る(ブレンダーの場面は読まない)
    // 帯の色: 絵を出している間は絵の端。島は、島の枠が読んだ色。その先は、その枠が読んだ色(読むまでは絵の端)。部屋は、着いた時に絵の端の色へ替え、送りが止まって0.3秒後に、描いた画の端を1回だけ読む
    if (f !== stillF) { stillF = f; stillAt = now; edgeRead = false; }
    const from = wait >= 0 ? imgs[wait] : k <= ISLAND ? shima.iro : k > HEYA && saki.iro || k;
    let e = null;
    if (edgeDirty || from !== edgeFrom) { e = wait >= 0 ? posterEdges(from) : k <= ISLAND || from !== k ? from : posterEdges(imgs[k]); if (e) { edgeFrom = from; edgeDirty = edgeRead = false; } }
    if (!e && k === HEYA && wait < 0 && !edgeRead && now - stillAt > 300) { edgeRead = true; edgeFrom = from; edgeDirty = false; e = [space.row(0.5), space.row(visibleBottom(size()[1]) - 1.5)]; }
    if (e) edge = e;
    if (edge && (e || fl !== edgeFl)) { setEdges(edge[0], edge[1], fl); edgeFl = fl; }
    n++; acc += now - last; cpu += performance.now() - now; last = now;
    if (n === 60) {
      stats.frameMs = +(acc / n).toFixed(1); stats.cpuMs = +(cpu / n).toFixed(2);
      if (space && k === HEYA) space.pace(stats.frameMs);
      n = 0; acc = 0; cpu = 0;
    }
  }
  function loop() {
    try { step(); } catch (err) { stats.errors.push(String(err && err.message || err)); flash.style.opacity = '0'; }
    requestAnimationFrame(loop);
  }
  api.mode = '3d';
  openIsland();
  addEventListener('resize', () => { edgeDirty = true; if (space) space.resize(); });
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { edgeDirty = true; });
  requestAnimationFrame(loop);
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const can3d = () => { try { const g = document.createElement('canvas').getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch (e) { return false; } };
if (reduce.matches || /[?&]poster\b/.test(location.search) || !can3d()) posterMode();
else { moving(); reduce.addEventListener('change', () => { if (reduce.matches) location.reload(); }); }

// 確かめ用: ?stats で、速さの数を画面に出し、部分ごとの重さを約40秒で自分で比べる(付けない時は、読みもしない)
if (/[?&]stats\b/.test(location.search)) import(ds.shiki.replace('chikumo3d', 'hakaru')).then(m => m.hakaru(api));
// 確かめ用: ?at=0.43 で、その進み(0〜1)の画で止める(シミュレータで場所ごとの画を撮る)
const atM = /[?&]at=([\d.]+)/.exec(location.search);
if (atM) api.setProgress(+atM[1]);
