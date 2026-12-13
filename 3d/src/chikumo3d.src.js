// chikumo.jp の「画面全部の3D空間」を映す式(タトバースの入口と、扉の向こうの6つの場所)。
// 3Dの場面はブレンダーで作って書き出した物 ── 作る式は tatoru-ios の Scripts/site_blender/。ここでは頂点を積まない。
//
// ■ 載せ方(頁に置くのはこれだけ)
//   <div data-chikumo3d data-glb="/3d/tatoverse.glb" data-draco="/3d/vendor/draco/"
//        data-posters="/3d/poster-0.webp,…,/3d/poster-6.webp" data-places="入口,部屋,島,タトベガス,タトモール,タトカフェ,タト空港" data-track="#track">
//     <img src="/3d/poster-0.webp" alt="" fetchpriority="high"></div>   ← 1枚目の絵を HTML に置くと、式より先に出る
//   <script type="module" src="/3d/chikumo3d.js"></script>
//   ・3Dは画面の端から端まで(position: fixed・高さ 100lvh・一番奥 z-index:0)。字やボタンは z-index:1 以上で上に重ねる
//   ・Safari(iOS 26)の上下の帯(時計の帯・下の道具の帯)の中は、iOS が頁に描かせない。帯の色は「画面の上の端・下の端に触れている
//     一番手前の fixed の物の background-color」で決まる(高さが 12px 未満の物・下に隠れた物は使われない ── シミュレータで確かめた)。
//     この式が上と下に高さ16pxの帯を置き、3D(または絵)の端の色を1秒に5回写す。帯は内側へ透ける(mask)ので、3Dとの継ぎ目は見えない
//     ── 字の層で帯の色を決めたいときは、上や下の端に触れる fixed の物(高さ12px以上・z-index 4 以上・背景色つき)を置く。それが一番手前になり、帯はその色になる
//   ・下へ送った量 ＝ data-track の要素(無ければ頁全体)を、どこまで送ったか(0〜1)。1つの場所は 100コマで、量は場所の数で等しく割る
//   ・頁の CSP に要る物: connect-src 'self' blob: data: / img-src 'self' blob: data: / script-src 'self' 'wasm-unsafe-eval' / worker-src 'self' blob:
// ■ 読む順(最初に読む量を増やさない)
//   ・最初は tatoverse.glb だけ(カメラの道・入口・部屋・こっこの元)。島から先は place-<n>.glb を、その場所の 1.6 場所手前まで来てから1つずつ読む
//   ・まだ読み終えていない場所へ着いたら、その場所のブレンダーの絵を出しておき、読み終えたら3Dへ替える
// ■ 今どの場所に居るか(後の鳴が字を重ねるのに使う)
//   ・<html data-place="部屋" data-place-index="1"> が変わる(CSS の [data-place="部屋"] で字を出し分けられる)
//   ・document に CustomEvent 'chikumo3d:place'(detail: {index, name})が、場所が替わるたびに来る
//   ・window.chikumo3d.progress(0〜1)・.place・.places・.mode('3d' か 'poster')・.stats(1コマの時間・読んだ量など)
//   ・window.chikumo3d.setProgress(p) で、送った量を外から渡すこともできる(data-track を使わない時)
// ■ 3Dが動かない端末(WebGL2 が無い)・動きを減らす設定(prefers-reduced-motion)の端末は、ブレンダーで撮った絵(data-posters)を
//   画面全部に出し、場所が替わると絵を替える(カメラは動かさない)。3Dの端末でも、読み込みの間は1枚目の絵が先に出る。
// ■ 作り直し: three(MIT)と束ねて 3d/chikumo3d.js にする ──
//   npm i --no-save three@0.187.0 && npx esbuild@0.28 3d/src/chikumo3d.src.js --bundle --minify --format=esm --legal-comments=eof --outfile=3d/chikumo3d.js
import { WebGLRenderTarget, Mesh, Shape, ShapeGeometry, Texture, WebGLRenderer, Scene, HemisphereLight, Color, AnimationMixer, MeshBasicMaterial, SRGBColorSpace, NoToneMapping } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

const FRAMES_PER_PLACE = 100;
const root = document.querySelector('[data-chikumo3d]');
const ds = root.dataset;
const posters = (ds.posters || '').split(',').filter(Boolean);
let places = (ds.places || '').split(',').filter(Boolean).map((name, i) => ({ name, frame: i * FRAMES_PER_PLACE + (i ? 2 : 0) }));
const track = ds.track ? document.querySelector(ds.track) : null;
const stats = { firstPoster: null, first3d: null, glbBytes: 0, loaded: [], frameMs: 0, cpuMs: 0, pixelRatio: 0, size: '', errors: [] };
addEventListener('error', e => stats.errors.push(String(e.message)));
addEventListener('unhandledrejection', e => stats.errors.push(String(e.reason && e.reason.message || e.reason)));
const api = window.chikumo3d = { progress: 0, place: null, places, mode: 'poster', stats, setProgress: null };

// ---------------------------------------------------------------- 一番奥の層(3D・絵・扉の光・帯の色)
Object.assign(root.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100lvh', zIndex: '0', overflow: 'hidden', background: '#efe6fb', pointerEvents: 'none' });
// 1枚目の絵は頁の HTML に <img> で置いておくと、この式が届く前に出る(置いてあればそれを使う)。2枚目からは要る時まで読まない
const given = [...root.querySelectorAll('img')];
const imgs = posters.map((src, i) => {
  const im = given.find(g => g.getAttribute('src') === src) || new Image();
  im.dataset.src = src; im.alt = ''; im.decoding = 'async';
  if (i === 0) {
    if (!im.getAttribute('src')) im.src = src;
    const mark = () => { stats.firstPoster = Math.round(performance.now()); edgeDirty = true; };
    if (im.complete && im.naturalWidth) { const e = performance.getEntriesByName(im.src)[0]; stats.firstPoster = Math.round(e ? e.responseEnd : performance.now()); }
    else { im.fetchPriority = 'high'; im.addEventListener('load', mark, { once: true }); }
  } else im.addEventListener('load', () => { edgeDirty = true; });
  Object.assign(im.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', opacity: i ? '0' : '1', transition: 'opacity .6s ease', zIndex: '1' });
  if (!im.parentNode) root.appendChild(im);
  return im;
});
function needPoster(i) { const im = imgs[i]; if (im && !im.getAttribute('src')) im.src = im.dataset.src; }
const flash = document.createElement('div');   // 扉をくぐる時の光(扉の中の光の幕と同じ色)
const FLASH = [255, 247, 238];
Object.assign(flash.style, { position: 'absolute', inset: '0', background: `rgb(${FLASH})`, opacity: '0', zIndex: '2' });
root.appendChild(flash);
// Safari の上下の帯へ写す色(上の端・下の端に触れる fixed の帯 ── 見た目は3Dの端と同じ色なので見えない)
const strips = ['top', 'bottom'].map(side => {
  const d = document.createElement('div');
  const fade = `linear-gradient(to ${side === 'top' ? 'bottom' : 'top'}, #000, transparent)`;
  Object.assign(d.style, { position: 'fixed', left: '0', right: '0', [side]: '0', height: '16px', zIndex: '3', backgroundColor: '#efe6fb', pointerEvents: 'none', webkitMaskImage: fade, maskImage: fade });
  document.body.appendChild(d); return d;   // 3Dの層(root)の外に置く ── Safari は端に触れる fixed の物のうち一番手前の色を帯に使う
});
let edgeDirty = true;
function setEdges(top, bottom, fl = 0) {
  const mix = c => c.map((v, q) => Math.round(v * (1 - fl) + FLASH[q] * fl));
  const t = `rgb(${mix(top)})`, b = `rgb(${mix(bottom)})`;
  if (strips[0].style.backgroundColor !== t) strips[0].style.backgroundColor = t;
  if (strips[1].style.backgroundColor !== b) { strips[1].style.backgroundColor = b; document.documentElement.style.backgroundColor = b; }
}
function visibleBottom(h) { const v = window.visualViewport; return Math.max(1, Math.min(h, v ? v.offsetTop + v.height : innerHeight)); }
// 絵の端の色(object-fit: cover で切れた後の、画面の上の端と下の端)
const pc = document.createElement('canvas'); pc.width = 8; pc.height = 1;
const pctx = pc.getContext('2d', { willReadFrequently: true });
function posterEdges(im) {
  if (!im || !im.naturalWidth) return null;
  const W = root.clientWidth || innerWidth, H = root.clientHeight || innerHeight;
  const s = Math.max(W / im.naturalWidth, H / im.naturalHeight);
  const sx = (im.naturalWidth - W / s) / 2, sy = (im.naturalHeight - H / s) / 2;
  const row = y => {
    pctx.drawImage(im, sx, Math.min(im.naturalHeight - 2, Math.max(0, y)), W / s, 2, 0, 0, 8, 1);
    const d = pctx.getImageData(0, 0, 8, 1).data; const c = [0, 0, 0];
    for (let i = 0; i < 8; i++) for (let q = 0; q < 3; q++) c[q] += d[i * 4 + q] / 8;
    return c;
  };
  try { return [row(sy + 1), row(sy + visibleBottom(H) / s - 3)]; } catch (e) { return null; }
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
  let shownK = -1;
  const tick = () => {
    api.progress = readProgress();
    const k = Math.min(placeAt(api.progress * lastFrame()), imgs.length - 1);
    announce(k);
    needPoster(k); needPoster(k + 1);
    imgs.forEach((im, i) => { im.style.opacity = i === k ? '1' : '0'; });
    if (k !== shownK || edgeDirty) { const e = posterEdges(imgs[k]); if (e) { setEdges(...e); edgeDirty = false; shownK = k; } }
  };
  addEventListener('scroll', tick, { passive: true }); addEventListener('resize', () => { edgeDirty = true; tick(); });
  imgs.forEach(im => im.addEventListener('load', tick));
  tick();
}

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const probe = document.createElement('canvas');
const context = !reduce.matches && !/[?&]poster\b/.test(location.search) && probe.getContext && probe.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', alpha: false });
if (!context) posterMode();
else start().catch(err => { console.warn('chikumo3d: 3Dを出せないので絵にする', err); canvasFail(); });

function canvasFail() { const c = root.querySelector('canvas'); if (c) c.remove(); posterMode(); }

// ---------------------------------------------------------------- 3D
async function start() {
  const renderer = new WebGLRenderer({ canvas: probe, context, alpha: false });
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = NoToneMapping;   // ブレンダーの絵(Standard)とそろえる
  let dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  const cv = renderer.domElement;
  Object.assign(cv.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', zIndex: '0' });
  root.insertBefore(cv, root.firstChild);
  let dead = false;   // 描く板を失ったら3Dの周回を止め、絵に任せる
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); dead = true; stats.lost = (stats.lost || 0) + 1; flash.style.opacity = '0'; canvasFail(); });
  const gl = renderer.getContext();

  const draco = new DRACOLoader(); draco.setDecoderPath(ds.draco || '/3d/vendor/draco/');
  draco.preload();   // モデルの転送中に解凍の準備も済ませる
  const loader = new GLTFLoader(); loader.setDRACOLoader(draco);
  const baseUrl = new URL(ds.glb || '/3d/tatoverse.glb', location.href);
  async function load(url) {
    const t0 = performance.now();
    const buf = await fetch(url).then(r => { if (!r.ok) throw new Error('glb ' + r.status); return r.arrayBuffer(); });
    stats.glbBytes += buf.byteLength;
    const g = await loader.parseAsync(buf, '');
    g.ms = Math.round(performance.now() - t0);
    return g;
  }
  const gltf = await load(baseUrl);
  const scene = new Scene();
  scene.add(gltf.scene);

  // 光を受けない物(マテリアルの名が unlit-): 空・扉の中の光・夜の窓・光る看板・こっこの輪郭線
  function unlit(node) {
    node.traverse(o => {
      if (!o.isMesh) return;
      const swap = m => {
        if (!m || !m.name || !m.name.startsWith('unlit-')) return m;
        const vc = !!o.geometry.attributes.color;
        const col = vc ? new Color(1, 1, 1) : (m.emissive && m.emissive.getHex() ? m.emissive.clone() : m.color.clone());
        const b = new MeshBasicMaterial({ color: col, map: m.emissiveMap || m.map || null, vertexColors: vc, side: m.side, transparent: m.transparent, fog: false });
        b.name = m.name; m.dispose(); return b;
      };
      o.material = Array.isArray(o.material) ? o.material.map(swap) : swap(o.material);
    });
  }
  unlit(gltf.scene);
  // こっこ: 置き場(extras kokko)へ、最初の glb の kokko-template を写して置く(網と絵は1つを皆で使う)
  const tpl = gltf.scene.getObjectByName('kokko-template');
  if (tpl) tpl.visible = false;
  function kokkos(node) {
    if (!tpl) return;
    const slots = []; node.traverse(o => { if (o.userData && o.userData.kokko) slots.push(o); });
    for (const s of slots) { const c = tpl.clone(); c.visible = true; c.position.set(0, 0, 0); c.quaternion.identity(); c.scale.set(1, 1, 1); s.add(c); }
  }
  kokkos(gltf.scene);

  const hemi = new HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
  const hemiOf = z => { try { return JSON.parse(z.userData.hemi); } catch (e) { return { sky: [1, 1, 1], ground: [1, 1, 1], i: 1 }; } };
  // 光(KHR_lights_punctual)は場所の子として来る ── 場所を隠せば光も消える
  const zones = [];
  function adoptZones(node) { node.traverse(o => { if (o.name.startsWith('zone-') && o.userData.hemi) { zones[o.userData.index || 0] = o; o.visible = false; } }); }
  adoptZones(gltf.scene);

  const camNode = gltf.scene.getObjectByName('cam');
  const camera = gltf.cameras[0];
  const ud = camNode ? camNode.userData : {};
  const parse = (v, d) => { try { return typeof v === 'string' ? JSON.parse(v) : (v ?? d); } catch (e) { return d; } };
  places = api.places = parse(ud.places, places);
  const cuts = parse(ud.cuts, []);
  const gap = +ud.cutGap || 1;   // 扉のコマ c から、次の場所の始まり c+gap までは飛ぶ
  const frames = +ud.frames || lastFrame();
  const fps = +ud.fps || 24;
  const parts = parse(ud.parts, []);   // [{index, file}] ── 島から先の場所

  // 扉の光の幕の手前に、次の場所の入口を映す。描画先は全6枚で共有する。
  const view = new WebGLRenderTarget(1, 1);
  const eye = camera.clone();
  const gateAspect = 2.1 / 3.4;
  const path = gltf.animations.find(c => c.name === 'scroll-cam').tracks;
  const sample = suffix => path.find(t => t.name.endsWith(suffix)).createInterpolant();
  const position = sample('.position'), rotation = sample('.quaternion');
  const portals = [];
  // Blender の gate (幅2.1、高さ3.4、上は半円) に合わせる。
  const arch = new Shape();
  arch.moveTo(-1.05, 0);
  arch.lineTo(1.05, 0);
  arch.absarc(0, 2.35, 1.05, 0, Math.PI);
  arch.closePath();
  const opening = new ShapeGeometry(arch);
  const uv = opening.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.1 + 0.5, uv.getY(i) / 3.4);
  function addPortal(g, clip) {
    const dest = Number(clip.name.slice('scroll-door-'.length));
    const leaf = g.scene.getObjectByName(clip.tracks[0].name.split('.')[0]);
    if (!leaf || !places[dest]) return;
    const screen = new Mesh(opening, new MeshBasicMaterial({ map: view.texture }));
    // 遠くでは扉に収め、近くでは次のカメラと同じ画面座標で見る。
    // 透視除算は補間後に行い、斜めから見ても三角形の境目を出さない。
    screen.material.onBeforeCompile = shader => {
      const vary = 'varying vec4 portalClip; varying float reveal;\n';
      shader.vertexShader = vary + shader.vertexShader.replace('#include <project_vertex>', `
        #include <project_vertex>
        portalClip = gl_Position;
        // 扉と画面のうち広い方まで描き、狭い方では左右だけ切り取る。
        float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
        float gate = ${gateAspect};
        portalClip.x *= min(1., aspect / gate);
        vMapUv.x = 0.5 + (vMapUv.x - 0.5) * min(1., gate / aspect);
        float depth = -(modelViewMatrix * vec4(0., 1.7, 0., 1.)).z;
        float height = 1.7 * projectionMatrix[1][1] / max(depth, 0.01);
        reveal = smoothstep(0.55, 1.0, height);
      `);
      shader.fragmentShader = vary + 'uniform mat3 mapTransform;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
        vec2 screenUV = 0.5 + 0.5 * portalClip.xy / portalClip.w;
        vec2 nextUV = (mapTransform * vec3(screenUV, 1.)).xy;
        diffuseColor *= texture2D(map, mix(vMapUv, nextUV, reveal));
      `);
    };
    screen.position.z = -0.12;
    screen.visible = false;
    leaf.parent.add(screen);
    portals[dest] = screen;
  }
  let activeScreen;
  function drawPortal(k, now) {
    const dest = k + 1, screen = portals[dest];
    if (activeScreen !== screen) {
      if (activeScreen) activeScreen.visible = false;
      activeScreen = screen;
    }
    if (!screen) return;
    needPoster(dest);
    if (!zones[dest]) {
      const im = imgs[dest];
      if (!im?.naturalWidth) return;
      if (!screen.userData.poster) {
        const tex = new Texture(im);
        tex.colorSpace = SRGBColorSpace;
        tex.needsUpdate = true;
        screen.userData.poster = tex;
      }
      const tex = screen.userData.poster;
      const ratio = im.naturalWidth / im.naturalHeight / eye.aspect;
      tex.repeat.set(Math.min(1, 1 / ratio), Math.min(1, ratio));
      tex.offset.set((1 - tex.repeat.x) / 2, (1 - tex.repeat.y) / 2);
      screen.material.map = tex;
    } else {
      // 次の場面の最初のカメラ位置。扉の中の動きは毎秒15回まで描く。
      if (screen.visible && screen.material.map === view.texture && now - screen.userData.drawn < 66) return;
      const time = places[dest].frame / fps;
      eye.position.fromArray(position.evaluate(time));
      eye.quaternion.fromArray(rotation.evaluate(time));
      const dirty = edgeDirty;
      showZone(dest);
      renderer.setRenderTarget(view);
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
      showZone(k);
      edgeDirty = dirty;
      screen.userData.drawn = now;
      screen.material.map = view.texture;
      screen.userData.poster?.dispose();
      delete screen.userData.poster;
    }
    screen.visible = true;
  }
  const mixers = [], scrollActs = [];
  function adoptAnims(g) {
    const mixer = new AnimationMixer(g.scene); mixers.push(mixer);
    for (const clip of g.animations) {
      // 親が扉で縮むと、書き出した子の足踏みに位置の飛びと縮みが混ざる。
      // 子には元の足踏みの傾きだけを与え、位置と大きさは行進する親に任せる。
      const step = /^loop-kokko-step-(\d+)$/.exec(clip.name);
      if (step) {
        const tilt = clip.tracks.find(t => t.name.endsWith('.quaternion'));
        clip.tracks = [tilt];
        tilt.times.forEach((time, i) => {
          const phase = (time / clip.duration + Number(step[1]) * 0.27) * 4 * Math.PI;
          const half = -0.04 * Math.sin(phase);
          tilt.values.set([0, 0, Math.sin(half), Math.cos(half)], i * 4);
        });
      }
      // 先頭が戸の手前に来るまでに開く。逆に送ると列が離れてから閉まる。
      if (clip.name === 'scroll-door-1') {
        for (const track of clip.tracks) track.times.forEach((t, i) => {
          track.times[i] = (t - 20 / fps) * 24 / 36;
        });
        clip.resetDuration();
      }
      if (clip.name.startsWith('scroll-kokko-walk-')) {
        // 大きさゼロのコマで向きが初期値に戻り、消える直前に半回転するのを防ぐ。
        const turn = clip.tracks.find(t => t.name.endsWith('.quaternion'));
        const size = clip.tracks.find(t => t.name.endsWith('.scale'));
        const end = size.times.findIndex((t, i) => size.values[3 * i] === 0);
        if (end > 0 && turn.times[end] === size.times[end])
          turn.values.copyWithin(4 * end, 4 * (end - 1), 4 * end);
      }
      if (clip.name.startsWith('scroll-door-')) addPortal(g, clip);
      const a = mixer.clipAction(clip);
      a.play();
      if (clip.name.startsWith('scroll-')) { a.paused = true; scrollActs.push(a); }
    }
  }
  adoptAnims(gltf);
  stats.loaded.push({ place: 0, ms: gltf.ms });

  let shown = -1;
  function showZone(k) {
    if (k === shown) return;
    shown = k;
    zones.forEach((z, i) => { if (z) z.visible = i === k; });
    const z = zones[k];
    if (z) { const h = hemiOf(z); hemi.color.setRGB(...h.sky); hemi.groundColor.setRGB(...h.ground); hemi.intensity = Math.PI * h.i; }   // i ＝ ブレンダーの絵の空の明るさ
    edgeDirty = true;
  }
  function precompile(k) {   // 場所ごとの光の組み合わせを先に作っておく(扉をくぐる時に詰まらない)
    const keep = shown; shown = -1; showZone(k);
    renderer.compile(scene, camera);
    shown = -1; if (keep >= 0) showZone(keep);
  }

  function resize() {
    const w = root.clientWidth || innerWidth, h = root.clientHeight || innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    eye.aspect = Math.max(camera.aspect, gateAspect);
    camera.updateProjectionMatrix(); eye.updateProjectionMatrix();
    const height = Math.min(cv.height, 960 / Math.max(1, eye.aspect));
    view.setSize(Math.max(1, Math.round(height * eye.aspect)), Math.max(1, Math.round(height)));
    if (activeScreen) activeScreen.userData.drawn = -Infinity;
    stats.size = `${w}x${h}@${dpr}`;
    edgeDirty = true;
  }
  addEventListener('resize', resize); resize();
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { edgeDirty = true; });
  for (let k = zones.length - 1; k >= 0; k--) if (zones[k]) precompile(k);
  shown = -1;

  // 島から先: 近づいてから1つずつ読む
  const state = {};   // index → 'loading' | 'ready' | 'failed'
  let busy = false;
  function pump(frame) {
    if (busy) return;
    const k = placeAt(frame);
    const due = parts.filter(p => !state[p.index] && frame >= places[p.index].frame - 1.6 * FRAMES_PER_PLACE);
    if (!due.length) return;
    const p = due.find(q => q.index === k) || due[0];   // 着いてしまった場所を先に
    busy = true; state[p.index] = 'loading'; needPoster(p.index);
    load(new URL(p.file, baseUrl)).then(g => {
      unlit(g.scene); kokkos(g.scene); adoptZones(g.scene); scene.add(g.scene); adoptAnims(g);
      precompile(p.index);
      state[p.index] = 'ready'; stats.loaded.push({ place: p.index, ms: g.ms });
    }).catch(err => { state[p.index] = 'failed'; console.warn('chikumo3d: 読めない場所', p.file, err); })
      .finally(() => { busy = false; });
  }

  api.mode = '3d';
  const rowBuf = new Uint8Array(4 * 4096);
  function glRow(y) {   // 描いた画の1行(CSS の y)の色の平均
    const W = cv.width, Hc = cv.height, H = root.clientHeight || innerHeight;
    const gy = Math.max(0, Math.min(Hc - 1, Math.round((H - y) * (Hc / H) - 0.5)));
    const n = Math.min(W, 4096);
    gl.readPixels(0, gy, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, rowBuf);
    const c = [0, 0, 0]; let m = 0;
    for (let i = 0; i < n; i += 8) { for (let q = 0; q < 3; q++) c[q] += rowBuf[i * 4 + q]; m++; }
    return c.map(v => v / m);
  }
  let frame = readProgress() * frames, n = 0, acc = 0, cpu = 0, last = performance.now(), slow = 0;
  let lastSide = null, flashAt = -1e9, edgeAt = 0, posterK = 0;
  function loop() {
    if (dead) return;
    try { step(); } catch (err) { stats.errors.push(String(err && err.message || err)); flash.style.opacity = '0'; }
    requestAnimationFrame(loop);
  }
  function step() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    api.progress = readProgress();
    const target = api.progress * frames;
    frame += (target - frame) * Math.min(1, dt * 7);   // やわらかく追いつく
    if (Math.abs(target - frame) < 0.01) frame = target;
    let f = frame;
    for (const c of cuts) if (f >= c - 4 && f < c + gap) f = c + gap;   // 枠が画面外に出たら、幕を通り越す前に次の入口へ
    for (const a of scrollActs) a.time = Math.min(f, a.getClip().duration * fps) / fps;
    for (const m of mixers) m.update(dt);
    const k = placeAt(f);
    showZone(k); announce(k);
    pump(Math.max(f, target));
    // まだ読み終えていない場所では、その場所の絵を上に出しておく
    const wait = !zones[k] ? k : -1;
    // 初回はこのフレームで描いた3Dにすぐ切り替える。静止画同士の切り替えは従来どおり。
    if (stats.first3d == null && imgs[0]) imgs[0].style.transitionDuration = '.18s';
    if (wait !== posterK) {
      posterK = wait; if (wait >= 0) needPoster(wait);
      imgs.forEach((im, i) => { im.style.opacity = i === wait ? '1' : '0'; });
      edgeDirty = true;
    }
    // 扉をくぐる光: 切り替えの瞬間だけ淡く光らせる(途中で止まっても白いまま残らない)
    const side = cuts.map(c => f > c).join();
    if (side !== lastSide) { if (lastSide != null) flashAt = now; lastSide = side; }
    const fl = 0.12 * Math.max(0, 1 - (now - flashAt) / 180);
    flash.style.opacity = fl.toFixed(3);
    drawPortal(k, now);
    renderer.render(scene, camera);
    // 帯の色: 描いた直後の画の上の端・下の端を読む(1秒に5回)。絵を出している間は絵の端
    if (stats.first3d != null && (edgeDirty || now - edgeAt > 200 || fl > 0)) {
      const im = wait >= 0 ? imgs[wait] : null;
      const e = im ? posterEdges(im) : [glRow(0.5), glRow(visibleBottom(root.clientHeight || innerHeight) - 1.5)];
      if (e) { setEdges(e[0], e[1], fl); edgeDirty = false; edgeAt = now; }
    }
    const used = performance.now() - now;
    if (stats.first3d == null) {
      stats.first3d = Math.round(performance.now());   // 頁を開いてから(ms)
      edgeDirty = true;
    }
    n++; acc += now - last; cpu += used; last = now;
    if (n === 60) {
      stats.frameMs = +(acc / n).toFixed(1); stats.cpuMs = +(cpu / n).toFixed(2); stats.pixelRatio = dpr;
      if (stats.frameMs > 24 && dpr > 1.25 && ++slow >= 2) { dpr = 1.25; renderer.setPixelRatio(dpr); resize(); }   // 重い端末は細かさを下げる
      n = 0; acc = 0; cpu = 0;
    }
  }
  requestAnimationFrame(loop);
  reduce.addEventListener('change', () => { if (reduce.matches) location.reload(); });
}

// 確かめ用: ?stats で数を画面の隅へ
const statsEl = /[?&]stats\b/.test(location.search) ? Object.assign(document.createElement('pre'), { style: 'position:fixed;left:6px;bottom:40%;z-index:9;margin:0;font:10px/1.25 ui-monospace,monospace;color:#3a2d5c;background:#fffc;padding:4px 6px;border-radius:8px;max-width:94vw;white-space:pre-wrap' }) : null;
if (statsEl) { document.body.appendChild(statsEl); setInterval(() => { statsEl.textContent = JSON.stringify({ mode: api.mode, place: api.place && api.place.name, p: +api.progress.toFixed(3), ...stats }); }, 500); }
// 確かめ用: ?at=0.43 で、その進み(0〜1)の画で止める(シミュレータで場所ごとの画を撮る)
const atM = /[?&]at=([\d.]+)/.exec(location.search);
if (atM) api.setProgress(+atM[1]);
