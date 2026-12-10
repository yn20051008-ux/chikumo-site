// chikumo.jp の「画面全部の3D空間」を映す式(タトバースの入口と、扉の向こうの場所)。
// 3Dの場面はブレンダーで作って書き出した物(tatoverse.glb)── 作る式は tatoru-ios の Scripts/site_blender/。ここでは頂点を積まない。
//
// ■ 載せ方(頁に置くのはこれだけ)
//   <div data-chikumo3d data-glb="/3d/tatoverse.glb" data-draco="/3d/vendor/draco/"
//        data-posters="/3d/poster-0.webp,/3d/poster-1.webp" data-places="入口,部屋" data-track="#track">
//     <img src="/3d/poster-0.webp" alt="" fetchpriority="high"></div>   ← 1枚目の絵を HTML に置くと、式より先に出る
//   <script type="module" src="/3d/chikumo3d.js"></script>
//   ・3Dは画面の端から端まで(position: fixed・高さ 100lvh ── Safari の上下の帯の下まで・一番奥 z-index:0)。字やボタンは z-index:1 以上で上に重ねる
//   ・下へ送った量 ＝ data-track の要素(無ければ頁全体)を、どこまで送ったか(0〜1)。1つの場所は 100コマで、量は場所の数で等しく割る
//   ・頁の CSP に要る物: connect-src 'self' blob: / img-src 'self' blob: data: / script-src 'self' 'wasm-unsafe-eval' / worker-src 'self' blob:
// ■ 今どの場所に居るか(後の鳴が字を重ねるのに使う)
//   ・<html data-place="部屋" data-place-index="1"> が変わる(CSS の [data-place="部屋"] で字を出し分けられる)
//   ・document に CustomEvent 'chikumo3d:place'(detail: {index, name})が、場所が替わるたびに来る
//   ・window.chikumo3d.progress(0〜1)・.place・.places・.mode('3d' か 'poster')・.stats(1コマの時間など)
//   ・window.chikumo3d.setProgress(p) で、送った量を外から渡すこともできる(data-track を使わない時)
// ■ 3Dが動かない端末(WebGL2 が無い)・動きを減らす設定(prefers-reduced-motion)の端末は、ブレンダーで撮った絵(data-posters)を
//   画面全部に出し、場所が替わると絵を替える(カメラは動かさない)。3Dの端末でも、読み込みの間は1枚目の絵が先に出る。
// ■ 作り直し: three(MIT)と束ねて 3d/chikumo3d.js にする ──
//   npm i --no-save three@0.187.0 && npx esbuild@0.28 3d/src/chikumo3d.src.js --bundle --minify --format=esm --legal-comments=eof --outfile=3d/chikumo3d.js
import { WebGLRenderer, Scene, HemisphereLight, Color, AnimationMixer, MeshBasicMaterial, SRGBColorSpace, NoToneMapping } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const FRAMES_PER_PLACE = 100;
const root = document.querySelector('[data-chikumo3d]');
const ds = root.dataset;
const posters = (ds.posters || '').split(',').filter(Boolean);
let places = (ds.places || '').split(',').filter(Boolean).map((name, i) => ({ name, frame: i * FRAMES_PER_PLACE + (i ? 1 : 0) }));
const track = ds.track ? document.querySelector(ds.track) : null;
const stats = { firstPoster: null, first3d: null, glbBytes: 0, frameMs: 0, cpuMs: 0, pixelRatio: 0, size: '' };
const api = window.chikumo3d = { progress: 0, place: null, places, mode: 'poster', stats, setProgress: null };

// ---------------------------------------------------------------- 一番奥の層(絵・3D・扉の光)
Object.assign(root.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100lvh', zIndex: '0', overflow: 'hidden', background: '#efe6fb', pointerEvents: 'none' });
// 1枚目の絵は頁の HTML に <img> で置いておくと、この式が届く前に出る(置いてあればそれを使う)
const given = [...root.querySelectorAll('img')];
const imgs = posters.map((src, i) => {
  const im = given.find(g => g.getAttribute('src') === src) || new Image();
  if (!im.src) { im.alt = ''; im.decoding = 'async'; im.src = src; }
  if (i === 0) {
    const mark = () => { stats.firstPoster = Math.round(performance.now()); };
    if (im.complete && im.naturalWidth) { const e = performance.getEntriesByName(im.src)[0]; stats.firstPoster = Math.round(e ? e.responseEnd : performance.now()); }
    else { im.fetchPriority = 'high'; im.addEventListener('load', mark, { once: true }); }
  } else im.loading = 'lazy';
  Object.assign(im.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', opacity: i ? '0' : '1', transition: 'opacity .6s ease' });
  if (!im.parentNode) root.appendChild(im);
  return im;
});
const flash = document.createElement('div');   // 扉をくぐる時の光(扉の中の光の幕と同じ色)
Object.assign(flash.style, { position: 'absolute', inset: '0', background: 'rgb(255,247,238)', opacity: '0' });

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
function announce(k) {
  if (api.place && api.place.index === k) return;
  api.place = { index: k, name: places[k] ? places[k].name : String(k) };
  document.documentElement.dataset.place = api.place.name;
  document.documentElement.dataset.placeIndex = String(k);
  document.dispatchEvent(new CustomEvent('chikumo3d:place', { detail: api.place }));
}
function lastFrame() { return Math.max(1, places.length) * FRAMES_PER_PLACE; }

// ---------------------------------------------------------------- 絵だけで見せる(3Dが動かない・動きを減らす)
function posterMode() {
  api.mode = 'poster';
  const tick = () => {
    api.progress = readProgress();
    const k = placeAt(api.progress * lastFrame());
    announce(k);
    imgs.forEach((im, i) => { im.style.opacity = i === Math.min(k, imgs.length - 1) ? '1' : '0'; if (i === k) im.loading = 'eager'; });
  };
  addEventListener('scroll', tick, { passive: true }); addEventListener('resize', tick);
  tick();
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const probe = document.createElement('canvas');
const can3d = !!(probe.getContext && probe.getContext('webgl2')) && !reduce.matches && !/[?&]poster\b/.test(location.search);
if (!can3d) posterMode();
else start().catch(err => { console.warn('chikumo3d: 3Dを出せないので絵にする', err); canvasFail(); });

function canvasFail() { const c = root.querySelector('canvas'); if (c) c.remove(); posterMode(); }

// ---------------------------------------------------------------- 3D
async function start() {
  const renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: false });
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = NoToneMapping;   // ブレンダーの絵(Standard)とそろえる
  let dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  const cv = renderer.domElement;
  Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', opacity: '0', transition: 'opacity .5s ease' });
  root.appendChild(cv); root.appendChild(flash);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); canvasFail(); });

  const draco = new DRACOLoader(); draco.setDecoderPath(ds.draco || '/3d/vendor/draco/');
  const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
  const buf = await fetch(ds.glb || '/3d/tatoverse.glb').then(r => { if (!r.ok) throw new Error('glb ' + r.status); return r.arrayBuffer(); });
  stats.glbBytes = buf.byteLength;
  const gltf = await loader.parseAsync(buf, '');
  draco.dispose();
  const scene = new Scene();
  scene.add(gltf.scene);

  // 光を受けない物(マテリアルの名が unlit-): 空・扉の中の光・夜の窓・こっこの輪郭線
  gltf.scene.traverse(o => {
    if (!o.isMesh) return;
    o.frustumCulled = true;
    const swap = m => {
      if (!m || !m.name || !m.name.startsWith('unlit-')) return m;
      const vc = !!o.geometry.attributes.color;
      const col = vc ? new Color(1, 1, 1) : (m.emissive && m.emissive.getHex() ? m.emissive.clone() : m.color.clone());
      const b = new MeshBasicMaterial({ color: col, map: m.emissiveMap || m.map || null, vertexColors: vc, side: m.side, transparent: m.transparent, fog: false });
      b.name = m.name; m.dispose(); return b;
    };
    o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
  });

  // 場所(zone-)と空の明かり
  const zones = [];
  gltf.scene.traverse(o => { if (o.name.startsWith('zone-') && o.userData.hemi) zones.push(o); });
  zones.sort((a, b) => (a.userData.index || 0) - (b.userData.index || 0));
  const hemi = new HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
  const hemiOf = z => { try { return JSON.parse(z.userData.hemi); } catch (e) { return { sky: [1, 1, 1], ground: [1, 1, 1], i: 1 }; } };
  // 光(KHR_lights_punctual)は場所の子として来る ── 場所を隠せば光も消える

  const camNode = gltf.scene.getObjectByName('cam');
  const camera = gltf.cameras[0];
  const ud = camNode ? camNode.userData : {};
  const parse = (v, d) => { try { return typeof v === 'string' ? JSON.parse(v) : (v ?? d); } catch (e) { return d; } };
  places = api.places = parse(ud.places, places);
  const cuts = parse(ud.cuts, []);
  const frames = +ud.frames || lastFrame();
  const fps = +ud.fps || 24;

  const mixer = new AnimationMixer(gltf.scene);
  const scrollActs = [];
  for (const clip of gltf.animations) {
    const a = mixer.clipAction(clip);
    a.play();
    if (clip.name.startsWith('scroll-')) { a.paused = true; scrollActs.push(a); }
  }

  let shown = -1;
  function showZone(k) {
    if (k === shown) return;
    shown = k;
    zones.forEach((z, i) => { z.visible = i === k; });
    const h = hemiOf(zones[k] || zones[0]);
    hemi.color.setRGB(...h.sky); hemi.groundColor.setRGB(...h.ground); hemi.intensity = Math.PI * h.i;   // i ＝ ブレンダーの絵の空の明るさ(World の Strength)
  }

  function resize() {
    const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    stats.size = `${w}x${h}@${dpr}`;
  }
  addEventListener('resize', resize); resize();

  for (let k = zones.length - 1; k >= 0; k--) { showZone(k); renderer.compile(scene, camera); }   // 場所ごとの光の組み合わせを先に作っておく(扉をくぐる時に詰まらない)
  shown = -1;
  api.mode = '3d';
  let frame = readProgress() * frames, n = 0, acc = 0, cpu = 0, last = performance.now(), slow = 0;
  let lastSide = null, flashAt = -1e9;
  function loop() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    api.progress = readProgress();
    const target = api.progress * frames;
    frame += (target - frame) * Math.min(1, dt * 7);   // やわらかく追いつく
    if (Math.abs(target - frame) < 0.01) frame = target;
    let f = frame;
    for (const c of cuts) if (f > c && f < c + 1) f = f - c < 0.5 ? c : c + 1;   // 扉をくぐる1コマは飛ぶ
    for (const a of scrollActs) a.time = Math.min(f, a.getClip().duration * fps) / fps;
    mixer.update(dt);
    const k = placeAt(f);
    showZone(k); announce(k);
    // 扉をくぐる光: 扉の手前では送った量で満ち、くぐった瞬間からは時間で引く(途中で止まっても白いまま残らない)
    const side = cuts.map(c => f > c).join();
    if (side !== lastSide) { if (lastSide != null) flashAt = now; lastSide = side; }
    let fl = Math.max(0, 1 - (now - flashAt) / 550);
    for (const c of cuts) if (f > c - 4 && f <= c) fl = Math.max(fl, (f - (c - 4)) / 4);
    flash.style.opacity = fl.toFixed(3);
    renderer.render(scene, camera);
    const used = performance.now() - now;
    if (stats.first3d == null) {
      stats.first3d = Math.round(performance.now());   // 頁を開いてから(ms)
      cv.style.opacity = '1';
      setTimeout(() => imgs.forEach(im => { im.style.opacity = '0'; }), 600);
    }
    n++; acc += now - last; cpu += used; last = now;
    if (n === 60) {
      stats.frameMs = +(acc / n).toFixed(1); stats.cpuMs = +(cpu / n).toFixed(2); stats.pixelRatio = dpr;
      if (stats.frameMs > 24 && dpr > 1.25 && ++slow >= 2) { dpr = 1.25; renderer.setPixelRatio(dpr); resize(); }   // 重い端末は細かさを下げる
      n = 0; acc = 0; cpu = 0;
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  reduce.addEventListener('change', () => { if (reduce.matches) location.reload(); });
}

// 確かめ用: ?stats で数を画面の隅へ
const statsEl = /[?&]stats\b/.test(location.search) ? Object.assign(document.createElement('pre'), { style: 'position:fixed;left:6px;bottom:6px;z-index:9;margin:0;font:11px/1.3 ui-monospace,monospace;color:#3a2d5c;background:#fffc;padding:4px 6px;border-radius:8px;max-width:94vw;white-space:pre-wrap' }) : null;
if (statsEl) { document.body.appendChild(statsEl); setInterval(() => { statsEl.textContent = JSON.stringify({ mode: api.mode, place: api.place && api.place.name, p: +api.progress.toFixed(3), ...stats }, null, 1); }, 500); }
