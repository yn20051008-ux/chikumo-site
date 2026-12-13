// トップの頁の式(3Dの式とは別)。
// 1) 3Dの式は、頁の字が1度描かれてから読む(字と1枚目の絵を先に出す ── 式が先に走ると最初の1コマが遅れる)
//    描く合図(requestAnimationFrame)が来ない時(裏のタブなど)も、0.4秒で読み始める
// 入口のモデルは3Dの式の到着を待たずに読み始める。静止画表示では不要。
const glb = document.querySelector('[data-chikumo3d]')?.dataset.glb;
if (glb && window.WebGL2RenderingContext && !matchMedia('(prefers-reduced-motion: reduce)').matches && !/[?&]poster\b/.test(location.search)) {
  const model = document.createElement('link');
  model.rel = 'preload';
  model.as = 'fetch';
  model.crossOrigin = 'anonymous';
  model.href = glb;
  document.head.appendChild(model);
}
let started = false;
const start3d = () => { if (!started) { started = true; import('/3d/chikumo3d.js'); } };
requestAnimationFrame(() => setTimeout(start3d, 0));
setTimeout(start3d, 400);

// 2) 比べ(ABテストの継): 今の比べを読み、A / B を決めて、見た・押したを数える(ab/ab.js)
import('/ab/ab.js').catch(() => document.documentElement.classList.add('ab-ready'));

// 3) 紙(よくある質問)が画面の上の端・下の端に触れている間だけ、端の帯(.edge)を紙の色で出す。
//    Safari(iOS 26)は、端に触れる一番手前の fixed の物の背景色を上下の帯に使う ── 3Dの式の帯(z-index 3)より手前(z-index 6)に置く。
const sheet = document.querySelector('.sheet');
const root = document.documentElement;
let queued = false;
function update() {
  queued = false;
  const r = sheet.getBoundingClientRect();
  root.classList.toggle('paper-bottom', r.top < innerHeight - 14);
  root.classList.toggle('paper-top', r.top <= 0);
}
function queue() { if (!queued) { queued = true; requestAnimationFrame(update); } }
addEventListener('scroll', queue, { passive: true });
addEventListener('resize', queue);
update();
