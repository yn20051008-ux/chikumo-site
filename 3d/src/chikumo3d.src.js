// chikumo.jp の3D空間のうち、扉の向こうの場所(部屋・タトベガス・タトモール・タトカフェ・タト空港)を映す式。
// 3Dの場面はブレンダーで作って書き出した物 ── 作る式は tatoru-ios の Scripts/site_blender/。ここでは頂点を積まない。
// 止め絵・送った量・場所・Safari の帯は 3d/src/michi.src.js が受け持つ。ここは、頼まれた場所を頼まれたコマで描くだけ。
//
// ■ 読む順(最初に読む量を増やさない)
//   ・島の途中まで進んだら、この式と tatoverse.glb(カメラの道・部屋・こっこの元)を読む。先の場所は place-<n>.glb を、頼まれた時に1つずつ読む
//   ・場面の番号はブレンダーの並び(1 部屋・3 ベガス・4 モール・5 カフェ・6 空港)。0 入口・2 島 は、アプリの本物の島に替わったので映さない
// ■ こっこ: 島の枠が貸す第三世代の描き手(kokko3)で、場面の置き場に描く。借りられない時は、場面に入っている前の世代のまま
// ■ open(core) → 描く口: canvas / want(場面) 読んでおく / has(場面) 描けるか / draw({zone, next, nextPoster, frame, dt, now}) /
//   first(場面) その場所の最初の画だけを描く(島の扉の中) / row(y) 描いた画の1行の色 / resize() / pace(1コマの時間)
// ■ 作り直し: three(MIT)と束ねて 3d/chikumo3d.js にする ──
//   npm i --no-save three@0.187.0 && npx esbuild@0.28 3d/src/chikumo3d.src.js --bundle --minify --format=esm --legal-comments=eof --outfile=3d/chikumo3d.js
import { Matrix4, Vector3, WebGLRenderTarget, Mesh, Shape, ShapeGeometry, Texture, WebGLRenderer, Scene, HemisphereLight, Color, AnimationMixer, MeshBasicMaterial, SRGBColorSpace, NoToneMapping } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';

// 場面の光 → こっこの描き手の光の倍率(絵で見て合わせた値)
const HIKARI = { sun: 3.2, sky: 1.05, ground: 0.6, amb: 0.5, exp: 0.62 };

export async function open({ ds, stats, imgs, needPoster, zone0, kokko3, mount, lost, size, fresh }) {
  const probe = document.createElement('canvas');
  const context = probe.getContext('webgl2', { antialias: true, powerPreference: 'high-performance', alpha: false });
  if (!context) throw new Error('webgl2');
  const renderer = new WebGLRenderer({ canvas: probe, context, alpha: false });
  renderer.outputColorSpace = SRGBColorSpace; renderer.toneMapping = NoToneMapping;   // ブレンダーの絵(Standard)とそろえる
  let dpr = Math.min(devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  const cv = renderer.domElement;
  mount(cv);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); stats.lost = (stats.lost || 0) + 1; lost(); });   // 描く板を失ったら、絵に任せる
  const gl = renderer.getContext();
  // 続けられない(式を組めない・こっこを描けない): 欠けた画や前の形のこっこを出さず、描く板を失った時と同じ道で絵に任せる
  function yameru(why) { stats.errors.push(why); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); else lost(); }
  renderer.debug.onShaderError = () => yameru('shader');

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
  // こっこ: 置き場(extras kokko)へ、島の枠から借りた第三世代の描き手で描く。glb の中の kokko-template(前の形)は出さない
  const tpl = gltf.scene.getObjectByName('kokko-template');
  if (tpl) tpl.visible = false;
  let K3;   // 描き手(undefined ＝ まだ借りていない・null ＝ 借りられない)。借りるまでは、その場所の止め絵を出しておく(has)
  cv.addEventListener('webglcontextrestored', () => { K3 = undefined; });   // 描く板が戻ったら、借り直す
  function borrow() {
    if (K3 !== undefined) return;
    const make = kokko3();
    if (make === undefined) return;   // 島の枠が、まだ届いていない
    const k = make ? make(gl) : null;
    if (k === undefined) return;      // 式を組んでいる間(頁を止めずに待つ)
    K3 = k;
    renderer.resetState();
    if (!K3) yameru('kokko3');
  }
  function kokkos(node) {
    const slots = []; node.traverse(o => { if (o.userData && o.userData.kokko) slots.push(o); });
    for (const s of slots) {
      let z = s; while (z && !z.userData.hemi) z = z.parent;
      if (z) (z.userData.birds ||= []).push(s);
    }
  }
  kokkos(gltf.scene);

  const hemi = new HemisphereLight(0xffffff, 0xffffff, 1); scene.add(hemi);
  const hemiOf = z => { try { return JSON.parse(z.userData.hemi); } catch (e) { return { sky: [1, 1, 1], ground: [1, 1, 1], i: 1 }; } };
  // 光(KHR_lights_punctual)は場所の子として来る ── 場所を隠せば光も消える
  const zones = [];
  function adoptZones(node) { node.traverse(o => { if (o.name.startsWith('zone-') && o.userData.hemi) { zones[o.userData.index || 0] = o; o.visible = false; } }); }
  adoptZones(gltf.scene);

  /** その場面の光を、こっこの描き手の光の形へ写す(日か、いちばん強い灯りを1つ + 空と床の照り返し)。 */
  const still = { poke: new Float32Array(16), sq: [1, 1, 1], lampK2: [0, 0, 0], win: [0, 0, 0, 0], fk: [1, 1, 1], dark: 0, blush: 0, wet: 0 };
  const vp = new Matrix4(), at = new Vector3(), from = new Vector3();
  function lightAt(z, spot) {
    const h = hemiOf(z), k = z.userData.lamps ||= (() => { const l = []; z.traverse(o => { if (o.isLight) l.push(o); }); return l; })();
    let best = 0, L = [0, 1, 0], sun = [0, 0, 0];
    for (const l of k) {
      l.getWorldPosition(from);
      const d = l.isDirectionalLight ? from.sub(l.target.getWorldPosition(new Vector3())) : from.sub(spot);
      const power = l.isDirectionalLight ? l.intensity : l.intensity / Math.max(1, d.lengthSq());
      if (power <= best) continue;
      best = power; d.normalize(); L = [d.x, Math.max(0.25, d.y), d.z]; const n = Math.hypot(...L); L = L.map(v => v / n);
      sun = [l.color.r, l.color.g, l.color.b].map(v => v * power / Math.PI);
    }
    const G = HIKARI, sky = h.sky.map(v => v * h.i * G.sky), ground = h.ground.map(v => v * h.i * G.ground);
    return { L, sun: sun.map(v => v * G.sun), sky, amb: ground.map(v => v * G.amb), bnc: ground, top: sky.map(v => v * 1.1), hor: sky.map((v, i) => (v + ground[i]) * 0.7), exp: G.exp };
  }
  /** いま描いた画の上へ、その場面のこっこを描く(奥行きは画のまま使う)。 */
  function birds(k, cam, now, screen) {
    const z = zones[k], list = z && z.userData.birds;
    if (!K3 || !list) return;
    try {
      gl.bindVertexArray(null); gl.frontFace(gl.CCW); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(true, true, true, true);
      [gl.SCISSOR_TEST, gl.STENCIL_TEST, gl.POLYGON_OFFSET_FILL, gl.SAMPLE_ALPHA_TO_COVERAGE].forEach(c => gl.disable(c));
      K3.iro(screen);
      if (screen) K3.frame(now / 1000, true);
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      cam.getWorldPosition(at); const eyeAt = [at.x, at.y, at.z];
      for (const s of list) {
        const M = s.matrixWorld.elements; if (Math.hypot(M[0], M[1], M[2]) < 0.05) continue;   // 扉へ入って縮んだ子
        s.getWorldPosition(at);
        const l = s.userData.light ||= lightAt(z, at);
        K3.draw(vp.elements, M, eyeAt, { ...still, ...l, rig: K3.rig(s.name, M, true, 0, now / 1000), layers: screen ? null : 3 });
      }
    } catch (err) { K3 = null; yameru('kokko3 ' + (err && err.message || err)); }   // 借りた描き手が使えなくなった
    renderer.resetState();
  }

  const camNode = gltf.scene.getObjectByName('cam');
  const camera = gltf.cameras[0];
  const ud = camNode ? camNode.userData : {};
  const parse = (v, d) => { try { return typeof v === 'string' ? JSON.parse(v) : (v ?? d); } catch (e) { return d; } };
  const starts = parse(ud.places, []).map(p => p.frame);   // 場面の番号 → 始まりのコマ
  const fps = +ud.fps || 24;
  const parts = parse(ud.parts, []);   // [{index, file}] ── 部屋から先の場所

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
    const from = Number(clip.name.slice('scroll-door-'.length)) - 1;   // この扉の在る場面
    const leaf = g.scene.getObjectByName(clip.tracks[0].name.split('.')[0]);
    if (!leaf) return;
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
    portals[from] = screen;
  }
  let activeScreen;
  /** 次の場面の最初のカメラ位置。 */
  function toStart(dest) {
    const time = starts[dest] / fps;
    eye.position.fromArray(position.evaluate(time));
    eye.quaternion.fromArray(rotation.evaluate(time));
  }
  function drawPortal(k, dest, posterAt, now) {
    const screen = dest == null ? null : portals[k];
    if (activeScreen !== screen) {
      if (activeScreen) activeScreen.visible = false;
      activeScreen = screen;
    }
    if (!screen) return;
    needPoster(posterAt);
    if (!has(dest)) {
      const im = imgs[posterAt];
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
      // 扉の中の動きは毎秒15回まで描く。
      if (screen.visible && screen.material.map === view.texture && now - screen.userData.drawn < 66) return;
      showZone(dest);
      toStart(dest);
      renderer.setRenderTarget(view);
      renderer.render(scene, eye);
      birds(dest, eye, now, false);
      renderer.setRenderTarget(null);
      showZone(k);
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
      if (clip.name.startsWith('scroll-door-')) addPortal(g, clip);
      const a = mixer.clipAction(clip);
      a.play();
      if (clip.name.startsWith('scroll-')) { a.paused = true; scrollActs.push(a); }
    }
  }
  adoptAnims(gltf);
  stats.loaded.push({ place: zone0, ms: gltf.ms });

  let shown = -1;
  function showZone(k) {
    if (k === shown) return;
    shown = k;
    zones.forEach((z, i) => { if (z) z.visible = i === k; });
    const z = zones[k];
    if (z) { const h = hemiOf(z); hemi.color.setRGB(...h.sky); hemi.groundColor.setRGB(...h.ground); hemi.intensity = Math.PI * h.i; }   // i ＝ ブレンダーの絵の空の明るさ
  }
  function precompile(k) {   // 場所ごとの光の組み合わせを先に作っておく(扉をくぐる時に詰まらない)
    const keep = shown; shown = -1; showZone(k);
    renderer.compile(scene, camera);
    renderer.setRenderTarget(view); renderer.compile(scene, eye); renderer.setRenderTarget(null);   // 扉の中に映す時の組み合わせ(画面とは色の形が違う)
    shown = -1; if (keep >= 0) showZone(keep);
  }

  /** 頼んだ式が全部組めるのを、頁を止めずに待つ。組めた物から1本ずつ、中身も聞いておく(描き始めてから聞くと、そこで頁が止まる)。 */
  const kiita = new Set();
  const sorou = () => new Promise(ok => {
    (function mawaru() {
      const nokori = renderer.info.programs.filter(p => !kiita.has(p)), p = nokori.find(q => q.isReady());
      if (!nokori.length || gl.isContextLost()) { ok(); return; }
      if (p) { kiita.add(p); p.getUniforms(); p.getAttributes(); }
      setTimeout(mawaru, p ? 0 : 30);
    })();
  });

  function resize() {
    const [w, h] = size();
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    eye.aspect = Math.max(camera.aspect, gateAspect);
    camera.updateProjectionMatrix(); eye.updateProjectionMatrix();
    const height = Math.min(cv.height, 960 / Math.max(1, eye.aspect));
    view.setSize(Math.max(1, Math.round(height * eye.aspect)), Math.max(1, Math.round(height)));
    if (activeScreen) activeScreen.userData.drawn = -Infinity;
    stats.size = `${w}x${h}@${dpr}`; stats.pixelRatio = dpr;
    fresh();
  }
  resize();
  borrow();
  precompile(zone0);
  shown = -1;

  // 部屋から先: 頼まれた場面を、1つずつ読む
  const state = { [zone0]: 'loading' };   // 場面 → 'loading' | 'ready' | 'failed'
  const has = z => { borrow(); return !!K3 && state[z] === 'ready'; };
  let busy = true;
  sorou().then(() => { state[zone0] = 'ready'; busy = false; });
  function want(z, posterAt) {
    if (busy || state[z]) return;
    const p = parts.find(q => q.index === z);
    if (!p) return;
    busy = true; state[z] = 'loading'; needPoster(posterAt);
    load(new URL(p.file, baseUrl)).then(async g => {
      unlit(g.scene); kokkos(g.scene); adoptZones(g.scene); scene.add(g.scene); adoptAnims(g);
      precompile(z);
      await sorou();
      state[z] = 'ready'; stats.loaded.push({ place: z, ms: g.ms });
    }).catch(err => { state[z] = 'failed'; console.warn('chikumo3d: 読めない場所', p.file, err); })
      .finally(() => { busy = false; });
  }

  const rowBuf = new Uint8Array(4 * 4096);
  function row(y) {   // 描いた画の1行(CSS の y)の色の平均
    const W = cv.width, Hc = cv.height, H = size()[1];
    const gy = Math.max(0, Math.min(Hc - 1, Math.round((H - y) * (Hc / H) - 0.5)));
    const n = Math.min(W, 4096);
    gl.readPixels(0, gy, n, 1, gl.RGBA, gl.UNSIGNED_BYTE, rowBuf);
    const c = [0, 0, 0]; let m = 0;
    for (let i = 0; i < n; i += 8) { for (let q = 0; q < 3; q++) c[q] += rowBuf[i * 4 + q]; m++; }
    return c.map(v => v / m);
  }
  function pose(frame, dt) {
    borrow();
    for (const a of scrollActs) a.time = Math.min(frame, a.getClip().duration * fps) / fps;
    for (const m of mixers) m.update(dt);
  }
  function draw({ zone, next, nextPoster, frame, dt, now }) {
    pose(frame, dt);
    showZone(zone);
    drawPortal(zone, next, nextPoster, now);
    renderer.render(scene, camera);
    birds(zone, camera, now, true);
  }
  // 島の扉の中の画: 毎秒15回まで描く
  let firstAt = -Infinity;
  function first(z, now) {
    if (now - firstAt < 66) return;
    const dt = Math.min(0.1, (now - firstAt) / 1000); firstAt = now;
    pose(starts[z], dt);
    showZone(z);
    if (activeScreen) activeScreen.visible = false;
    renderer.render(scene, camera);
    birds(z, camera, now, true);
  }
  let slow = 0;
  function pace(ms) {   // 重い端末は細かさを下げる
    if (ms > 24 && dpr > 1.25 && ++slow >= 2) { dpr = 1.25; renderer.setPixelRatio(dpr); resize(); }
  }
  return { canvas: cv, want, has, draw, first, row, resize, pace };
}
