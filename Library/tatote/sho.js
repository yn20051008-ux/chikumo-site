/* 章の頁。data/hon-<id>.json(機械が履歴から作る)を読んで、その日の版と、行の生まれを出す。
   元は tatoru-ios の Scripts/hondana/sho.js。chikumo-site の側を手で直さない */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var D, day, cur = null, sel = null;
  var hon = $('hon'), range = $('range'), id = document.body.dataset.id;

  function t0() { return Date.parse(D.first + 'T00:00:00Z'); }
  function idx(isoDate) { return Math.round((Date.parse(isoDate + 'T00:00:00Z') - t0()) / 864e5); }
  function dateOf(i) { return new Date(t0() + i * 864e5); }
  function iso(i) { return dateOf(i).toISOString().slice(0, 10); }
  function ja(i) { var t = dateOf(i); return t.getUTCFullYear() + '年' + (t.getUTCMonth() + 1) + '月' + t.getUTCDate() + '日'; }
  function jad(s) { return ja(idx(s)); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function M(s) { return '<span class="m">' + s + '</span>'; }

  /* 字は1つも足さない・引かない。色と太さだけ付ける(Scripts/hondana.py の line_html と同じ) */
  function kind(s, st) {
    if (/^\s*```/.test(s)) { st.code = !st.code; return 'cd'; }
    if (st.code) return 'cd';
    if (!s.trim()) return 'e';
    var m = /^(#{1,6}) /.exec(s); if (m) return 'h' + Math.min(4, m[1].length);
    if (/^\s*\|/.test(s)) return 'tb';
    if (/^\s*>/.test(s)) return 'bq';
    return '';
  }
  function inline(s, k) {
    if (k === 'cd') return esc(s);
    var head = '';
    if (k.charAt(0) === 'h') { var m = /^(#{1,6} )/.exec(s); head = M(m[1]); s = s.slice(m[1].length); }
    return head + s.split(/(`[^`]+`)/).map(function (p) {
      if (p.length > 2 && p.charAt(0) === '`' && p.charAt(p.length - 1) === '`') return M('`') + '<code>' + esc(p.slice(1, -1)) + '</code>' + M('`');
      var t = esc(p);
      t = t.replace(/\*\*([^*]+)\*\*/g, M('**') + '<b>$1</b>' + M('**'));
      t = t.replace(/\[([^\]\[<>]+)\]\(([^)\s<>]+)\)/g, M('[') + '$1' + M(']($2)'));
      if (k === 'tb') t = t.replace(/\|/g, M('|'));
      return t;
    }).join('');
  }
  function mix(a, b, f) { return [0, 1, 2].map(function (i) { return Math.round(a[i] + (b[i] - a[i]) * f); }); }
  function age(f) {
    var o = [125, 95, 199], m = [240, 196, 92], n = [224, 69, 127];
    var c = f < .5 ? mix(o, m, f * 2) : mix(m, n, (f - .5) * 2);
    return 'rgb(' + c.join(',') + ')';
  }
  function birth(v, n) { var o = v.o[n]; return D.commits[o ? o[0] : v.b[n]].d; }
  function frac(v, n) { var span = Math.max(1, v.day); return Math.max(0, Math.min(1, idx(birth(v, n)) / span)); }

  function versionAt(i) { var r = null; D.versions.forEach(function (v) { if (v.day <= i) r = v; }); return r; }

  function render(v) {
    cur = v; sel = null;
    var none = $('none');
    if (!v || v.gone || v.held) {
      hon.innerHTML = ''; $('strip').innerHTML = '';
      none.hidden = false;
      none.textContent = !v ? 'この日は、まだこの本は在りません。' : v.gone ? 'この日、この本は棚に在りません。' : 'この日の版は出していません(出してはいけない語の門に当たったため)。';
      $('vn').textContent = v && v.held ? v.n : 0; return;
    }
    none.hidden = true;
    var st = { code: false }, h = '', s = '';
    v.t.forEach(function (li, n) {
      var text = D.L[li], k = kind(text, st);
      if (k === 'e') { h += '<li class="e" id="L' + (n + 1) + '"></li>'; s += '<i class="e"></i>'; return; }
      var a = age(frac(v, n));
      h += '<li class="' + k + '" id="L' + (n + 1) + '" tabindex="0" style="--a:' + a + '">' + inline(text, k) + '</li>';
      s += '<i style="--a:' + a + '"></i>';
    });
    hon.innerHTML = h; $('strip').innerHTML = s;
    $('vn').textContent = v.t.length;
  }

  var RW = 640, RH = 170, PT = 12, PB = 30;
  function rx(i) { return RW * i / Math.max(1, D.n - 1); }
  function sizeAt(i) { var n = 0; D.sizes.forEach(function (s) { if (s[0] <= i) n = s[1]; }); return n; }
  function rings() {
    var svg = $('rings'), max = 1, p = '', h = '';
    D.sizes.forEach(function (s) { if (s[1] > max) max = s[1]; }); max *= 1.12;
    function y(v) { return PT + (RH - PT - PB) * (1 - v / max); }
    h += '<rect width="' + RW + '" height="' + RH + '" fill="#faf6ff"/>';
    for (var i = 0; i < D.n; i++) {
      var t = dateOf(i);
      if (t.getUTCDate() === 1) h += '<line x1="' + rx(i) + '" x2="' + rx(i) + '" y1="' + PT + '" y2="' + (RH - PB) + '" stroke="#e6dcf5"/><text class="ax" x="' + (rx(i) + 3) + '" y="' + (RH - 8) + '">' + (t.getUTCMonth() + 1) + '月</text>';
      var x0 = rx(Math.max(0, i - .5)), x1 = rx(Math.min(D.n - 1, i + .5)), yy = y(sizeAt(i));
      p += (i ? 'L' : 'M') + x0.toFixed(1) + ' ' + yy.toFixed(1) + 'L' + x1.toFixed(1) + ' ' + yy.toFixed(1);
    }
    h += '<path d="' + p + 'L' + RW + ' ' + y(0) + 'L0 ' + y(0) + 'Z" fill="#c894e8" opacity=".75"/>';
    D.sizes.forEach(function (s) { if (s[1]) h += '<circle cx="' + rx(s[0]) + '" cy="' + y(s[1]) + '" r="4" fill="#fff" stroke="#7d5fc7" stroke-width="2"/>'; });
    h += '<line id="rc" y1="4" y2="' + (RH - PB) + '" stroke="#3a2d5c" stroke-width="2"/><circle id="rd" r="6" fill="#fff" stroke="#c9346f" stroke-width="3"/>';
    svg.setAttribute('viewBox', '0 0 ' + RW + ' ' + RH); svg.innerHTML = h;
    svg._y = y;
    var down = false;
    function pick(ev) { var r = svg.getBoundingClientRect(); set(Math.round((ev.clientX - r.left) / r.width * (D.n - 1))); }
    svg.addEventListener('pointerdown', function (ev) { down = true; svg.setPointerCapture(ev.pointerId); pick(ev); });
    svg.addEventListener('pointermove', function (ev) { if (down) pick(ev); });
    svg.addEventListener('pointerup', function () { down = false; });
    svg.addEventListener('pointercancel', function () { down = false; });
  }

  function set(i) {
    i = Math.max(0, Math.min(D.n - 1, i)); day = i;
    range.value = i; range.setAttribute('aria-valuetext', ja(i));
    $('barDate').textContent = ja(i);
    var v = versionAt(i);
    if (v !== cur || !hon.firstChild && v && !v.gone && !v.held) { shut(); render(v); }
    $('vd').textContent = v && !v.gone ? ja(v.day) : ja(i);
    var svg = $('rings');
    $('rc').setAttribute('x1', rx(i)); $('rc').setAttribute('x2', rx(i)); $('rd').setAttribute('cx', rx(i)); $('rd').setAttribute('cy', svg._y(sizeAt(i)));
    var q = i === D.n - 1 ? '' : '?d=' + iso(i);
    try { history.replaceState(null, '', location.pathname + q + location.hash); } catch (e) {}
    var links = document.querySelectorAll('a[data-ch]');
    for (var k = 0; k < links.length; k++) links[k].href = links[k].dataset.ch + q;
  }

  function rec(c) {
    return (c.s === null ? '(この記録の題は出していません)' : esc(c.s)) + '<small>' + jad(c.d) + ' ・ ' + (c.pr ? 'PR ' + c.pr + ' ・ ' : '') + '記録 ' + c.h + '</small>';
  }
  function sheet(n) {
    var v = cur; if (!v || !v.t) return;
    var text = D.L[v.t[n]]; if (!text.trim()) return;
    if (sel !== null && hon.children[sel]) hon.children[sel].classList.remove('on');
    sel = n; hon.children[n].classList.add('on');
    var b = D.commits[v.b[n]], o = v.o[n], born = birth(v, n), old = v.day - idx(born);
    var h = '<h3>' + (n + 1) + '行目の生まれ</h3><div class="src" style="--a:' + age(frac(v, n)) + '">' + esc(text) + '</div><dl>';
    h += '<dt>生まれた日</dt><dd>' + jad(born) + '<small>' + (old > 0 ? 'この版の ' + old + '日前' : 'この版と同じ日') + '</small></dd>';
    if (o) {
      h += '<dt>どこから来た</dt><dd>「' + esc(D.from[o[1]]) + '」から移った行</dd>';
      h += '<dt>元の本での記録</dt><dd>' + rec(D.commits[o[0]]) + '</dd>';
      h += '<dt>この本へ来た記録</dt><dd>' + rec(b) + '</dd>';
    } else {
      h += '<dt>生まれた記録</dt><dd>' + rec(b) + '</dd>';
    }
    h += '</dl>';
    if (v.h && v.h[n] && v.h[n].length > 1) {
      h += '<dl><dt>変えてきた記録</dt><dd>' + v.h[n].length + '回</dd></dl><ol class="hist">' + v.h[n].map(function (ci) {
        var c = D.commits[ci]; return '<li>' + jad(c.d) + ' ' + (c.s === null ? '(題は出していません)' : esc(c.s)) + (c.pr ? ' (PR ' + c.pr + ')' : '') + '</li>';
      }).join('') + '</ol>';
    }
    (v.q[n] || []).forEach(function (qq) {
      var q = D.quotes[qq[0]];
      if (q.q === null) return;
      h += '<blockquote>「' + esc(q.q) + '」<small>オーナー ' + jad(q.d) + ' ・ ' + (qq[1] === 0 ? 'この行が字のまま引いている言葉' : '同じ記録(' + D.commits[qq[1] - 1].h + ')が残した言葉') + '</small></blockquote>';
    });
    $('sheetBody').innerHTML = h;
    $('sheet').classList.add('on'); $('veil').classList.add('on'); $('sheet').scrollTop = 0;
  }
  function shut() {
    if (sel !== null && hon.children[sel]) hon.children[sel].classList.remove('on');
    sel = null; $('sheet').classList.remove('on'); $('veil').classList.remove('on');
  }

  function start(data) {
    D = data; range.max = D.n - 1; rings();
    var m = /[?&]d=(\d{4}-\d{2}-\d{2})/.exec(location.search), i0 = D.n - 1;
    if (m) { var d0 = idx(m[1]); if (d0 >= 0 && d0 < D.n) i0 = d0; }
    cur = undefined; set(i0);
    range.addEventListener('input', function () { set(+range.value); });
    $('today').addEventListener('click', function () { set(D.n - 1); });
    function which(ev) { var li = ev.target.closest('li'); return li && li.parentNode === hon ? Array.prototype.indexOf.call(hon.children, li) : -1; }
    hon.addEventListener('click', function (ev) { var n = which(ev); if (n >= 0) sheet(n); });
    hon.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { var n = which(ev); if (n >= 0) { ev.preventDefault(); sheet(n); } } });
    $('veil').addEventListener('click', shut); $('sheetX').addEventListener('click', shut);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') shut(); });
    var hm = /^#L(\d+)$/.exec(location.hash);  /* …/hon/mei/#L100 で、その行の生まれを開く */
    if (hm && hon.children[+hm[1] - 1]) { hon.children[+hm[1] - 1].scrollIntoView({ block: 'start' }); sheet(+hm[1] - 1); }
    document.documentElement.dataset.ready = '1';
  }

  fetch('../../data/hon-' + id + '.json').then(function (r) { return r.json(); }).then(start).catch(function (e) { console.error(e); });
})();
