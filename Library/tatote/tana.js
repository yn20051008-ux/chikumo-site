/* 生きている本棚。data/tana.json(機械が履歴から作る)を読んで、その日の棚を並べる。
   元は tatoru-ios の Scripts/hondana/tana.js。chikumo-site の側を手で直さない */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var D, day, playing = null, picked = null;
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var shelf = $('shelf'), range = $('range');

  function dateOf(i) { var t = new Date(D.first + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + i); return t; }
  function iso(i) { return dateOf(i).toISOString().slice(0, 10); }
  function ja(i) { var t = dateOf(i); return t.getUTCFullYear() + '年' + (t.getUTCMonth() + 1) + '月' + t.getUTCDate() + '日'; }
  function num(n) { return n.toLocaleString('ja-JP'); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function at(b, i) { var v = [0, 0], s = b.s; for (var k = 0; k < s.length && s[k][0] <= i; k++) v = [s[k][1], s[k][2]]; return v; }
  function dark(hex) { var r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16); return (r * 299 + g * 587 + b * 114) / 1000 < 150; }

  function prepare() {
    D.total = []; D.byLayer = D.layers.map(function () { return []; }); D.count = [];
    D.maxBook = 1;
    for (var i = 0; i < D.n; i++) {
      var t = 0, c = 0, L = D.layers.map(function () { return 0; });
      D.books.forEach(function (b) { var v = at(b, i)[0]; if (v) { t += v; c++; L[b.l] += v; if (v > D.maxBook) D.maxBook = v; } });
      D.total.push(t); D.count.push(c); L.forEach(function (v, k) { D.byLayer[k].push(v); });
    }
    D.maxTotal = Math.max.apply(null, D.total);
    D.books.forEach(function (b, k) {
      var e = document.createElement('div'); e.className = 'sp'; e.dataset.k = k;
      e.style.setProperty('--c', D.layers[b.l][1]); e.style.setProperty('--t', dark(D.layers[b.l][1]) ? '#fff' : '#3a2d5c');
      e.innerHTML = '<b>' + esc(b.t) + '</b>'; e.style.opacity = 0; e.style.width = '0px';
      if (b.u) e.classList.add('open');
      shelf.appendChild(e); b.el = e; b.was = 0;
      if (b.u) { b.mk = document.createElement('i'); b.mk.className = 'mk'; b.mk.style.opacity = 0; shelf.appendChild(b.mk); }
    });
  }

  /* 厚さ = 行数 × 定数。定数はどの日も同じ(いちばん厚い本が棚板1枚に収まる大きさ) */
  function layout(animate) {
    var W = shelf.clientWidth - 16, k = W / D.maxBook, H = W > 600 ? 150 : 124, G = 2, ROW = H + 22;
    var x = 0, row = 0, rows = 1;
    D.books.forEach(function (b) {
      var v = at(b, day)[0], prev = day > 0 ? at(b, day - 1)[0] : 0, e = b.el;
      var ghost = !v && prev > 0, n = ghost ? prev : v;
      if (!n) { e.style.opacity = 0; e.style.pointerEvents = 'none'; e.classList.remove('ghost', 'born'); b.was = 0; if (b.mk) b.mk.style.opacity = 0; return; }
      var w = Math.max(2, n * k);
      if (x + w > W + .5 && x > 0) { row++; x = 0; }
      e.style.left = (8 + x) + 'px'; e.style.top = (12 + row * ROW) + 'px'; e.style.width = w + 'px'; e.style.height = H + 'px';
      e.style.opacity = 1; e.style.pointerEvents = 'auto';
      e.classList.toggle('ghost', ghost); e.classList.toggle('thin', w < 8); e.classList.toggle('wide', w >= 30);
      e.firstChild.style.display = w >= 17 ? '' : 'none';
      if (animate && !still && !b.was && !ghost && day > 0 && !prev) { e.classList.remove('born'); void e.offsetWidth; e.classList.add('born'); }
      if (b.mk) { b.mk.style.left = (8 + x + w / 2 - 3.5) + 'px'; b.mk.style.top = (12 + row * ROW + H + 1) + 'px'; b.mk.style.opacity = ghost ? 0 : 1; }
      b.was = n; x += w + G; rows = row + 1;
    });
    shelf.style.height = (rows * ROW + 6) + 'px';
    var boards = shelf.querySelectorAll('.board');
    for (var r = 0; r < Math.max(rows, boards.length); r++) {
      var bd = boards[r];
      if (!bd) { bd = document.createElement('i'); bd.className = 'board'; shelf.appendChild(bd); }
      bd.style.top = (12 + r * ROW + H) + 'px'; bd.style.opacity = r < rows ? 1 : 0;
    }
  }

  function news() {
    var born = [], gone = [], up = null, down = null;
    D.books.forEach(function (b) {
      var v = at(b, day)[0], p = day > 0 ? at(b, day - 1)[0] : 0, d = v - p;
      if (v && !p) born.push(b.t); else if (!v && p) gone.push(b.t);
      else if (d > 0 && (!up || d > up[1])) up = [b.t, d]; else if (d < 0 && (!down || d < down[1])) down = [b.t, d];
    });
    var out = [];
    function names(a) { return a.slice(0, 4).map(esc).join('・') + (a.length > 4 ? ' ほか' + (a.length - 4) + '冊' : ''); }
    if (born.length) out.push('<b>生まれた本</b> ' + names(born));
    if (gone.length) out.push('<b>消えた本</b> ' + names(gone));
    if (up) out.push('<b>いちばん太った本</b> ' + esc(up[0]) + ' +' + num(up[1]) + '行');
    if (down) out.push('<b>いちばん痩せた本</b> ' + esc(down[0]) + ' −' + num(-down[1]) + '行');
    if (!out.length) out.push('<span class="q">この日は、どの本も変わっていません</span>');
    out.push('<span class="q">この日の版 ' + D.c[day] + '</span>');
    $('news').innerHTML = out.join('<br>');
  }

  function list() {
    var rows = D.books.map(function (b, k) { return [k, at(b, day)]; }).filter(function (r) { return r[1][0] || r[1][1]; });
    rows.sort(function (a, b) { return b[1][0] - a[1][0]; });
    var max = rows.length ? rows[0][1][0] : 1;
    $('listn').textContent = '本の名前と行数(' + rows.length + '冊)';
    $('list').innerHTML = rows.map(function (r) {
      var b = D.books[r[0]];
      return '<li><button type="button" data-k="' + r[0] + '" style="--c:' + D.layers[b.l][1] + '"><i style="width:' + (100 * r[1][0] / max).toFixed(2) + '%"></i><span>' + esc(b.t) +
        (b.u ? ' <span class="k">ひらける</span>' : '') + '</span><span class="n">' + num(r[1][0]) + '行</span></button></li>';
    }).join('');
  }

  /* 年輪: 層ごとに積んだ、日ごとの行数 */
  var RW = 640, RH = 250, PL = 4, PT = 10, PB = 30;
  function rx(i) { return PL + (RW - 2 * PL) * i / Math.max(1, D.n - 1); }
  function ry(v, max) { return PT + (RH - PT - PB) * (1 - v / max); }
  function steps(vals, base, max) {
    var up = '', dn = '', n = vals.length;
    for (var i = 0; i < n; i++) {
      var x0 = rx(i - .5 < 0 ? 0 : i - .5), x1 = rx(i + .5 > n - 1 ? n - 1 : i + .5);
      up += (i ? 'L' : 'M') + x0.toFixed(1) + ' ' + ry(base[i] + vals[i], max).toFixed(1) + 'L' + x1.toFixed(1) + ' ' + ry(base[i] + vals[i], max).toFixed(1);
      dn = 'L' + x1.toFixed(1) + ' ' + ry(base[i], max).toFixed(1) + 'L' + x0.toFixed(1) + ' ' + ry(base[i], max).toFixed(1) + dn;
    }
    return up + dn + 'Z';
  }
  function rings() {
    var svg = $('rings'), max = D.maxTotal * 1.04, base = D.total.map(function () { return 0; }), h = '';
    h += '<rect x="0" y="0" width="' + RW + '" height="' + RH + '" fill="#faf6ff"/>';
    for (var i = 0; i < D.n; i++) {
      var t = dateOf(i);
      if (t.getUTCDate() === 1) {
        h += '<line x1="' + rx(i) + '" x2="' + rx(i) + '" y1="' + PT + '" y2="' + (RH - PB) + '" stroke="#e6dcf5" stroke-width="1"/>';
        h += '<text class="ax" x="' + (rx(i) + 3) + '" y="' + (RH - 8) + '">' + (t.getUTCMonth() + 1) + '月</text>';
      }
    }
    D.layers.forEach(function (L, k) {
      h += '<path d="' + steps(D.byLayer[k], base, max) + '" fill="' + L[1] + '"/>';
      base = base.map(function (v, i) { return v + D.byLayer[k][i]; });
    });
    h += '<line id="rc" y1="' + (PT - 4) + '" y2="' + (RH - PB) + '" stroke="#3a2d5c" stroke-width="2"/><circle id="rd" r="6" fill="#fff" stroke="#c9346f" stroke-width="3"/>';
    svg.setAttribute('viewBox', '0 0 ' + RW + ' ' + RH); svg.innerHTML = h;
    function pick(ev) {
      var r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * RW;
      set(Math.round((x - PL) / (RW - 2 * PL) * (D.n - 1)), true);
    }
    var down = false;
    svg.addEventListener('pointerdown', function (ev) { down = true; stop(); svg.setPointerCapture(ev.pointerId); pick(ev); });
    svg.addEventListener('pointermove', function (ev) { if (down) pick(ev); });
    svg.addEventListener('pointerup', function () { down = false; });
    svg.addEventListener('pointercancel', function () { down = false; });
  }

  function set(i, animate) {
    i = Math.max(0, Math.min(D.n - 1, i)); day = i;
    range.value = i; range.setAttribute('aria-valuetext', ja(i));
    $('date').textContent = ja(i); $('barDate').textContent = ja(i);
    $('stat').textContent = D.count[i] + '冊 ・ ' + num(D.total[i]) + '行';
    var d = i > 0 ? D.total[i] - D.total[i - 1] : 0;
    $('delta').innerHTML = i === 0 ? '最初の日' : d > 0 ? '前の日より <b class="up">+' + num(d) + '行</b> 太った' : d < 0 ? '前の日より <b class="down">−' + num(-d) + '行</b> 痩せた' : '前の日と同じ厚さ';
    layout(animate); news();
    var rc = $('rc'), rd = $('rd');
    if (rc) { rc.setAttribute('x1', rx(i)); rc.setAttribute('x2', rx(i)); rd.setAttribute('cx', rx(i)); rd.setAttribute('cy', ry(D.total[i], D.maxTotal * 1.04)); }
    $('listn').textContent = '本の名前と行数(' + D.count[i] + '冊)';
    if ($('listbox').open) list();
    var q = i === D.n - 1 ? '' : '?d=' + iso(i);
    try { history.replaceState(null, '', location.pathname + q); } catch (e) {}
    var links = document.querySelectorAll('a[data-ch]');
    for (var k = 0; k < links.length; k++) links[k].href = links[k].dataset.ch + q;
    if (picked !== null) sheet(picked, true);
  }

  function stop() { if (playing) { clearInterval(playing); playing = null; $('play').textContent = '▶'; $('play').setAttribute('aria-label', '最初の日からきょうまでを流す'); } }
  function play() {
    if (playing) return stop();
    if (day >= D.n - 1) set(0, false);
    $('play').textContent = '❚❚'; $('play').setAttribute('aria-label', '止める');
    playing = setInterval(function () { if (day >= D.n - 1) return stop(); set(day + 1, true); }, still ? 260 : 110);
  }

  function spark(b) {
    var W = 420, H = 90, max = 1, vals = [];
    for (var i = 0; i < D.n; i++) { var v = at(b, i)[0]; vals.push(v); if (v > max) max = v; }
    var p = '';
    for (i = 0; i < D.n; i++) { var x0 = W * i / D.n, x1 = W * (i + 1) / D.n, y = 6 + (H - 12) * (1 - vals[i] / max); p += (i ? 'L' : 'M') + x0.toFixed(1) + ' ' + y.toFixed(1) + 'L' + x1.toFixed(1) + ' ' + y.toFixed(1); }
    var cx = W * (day + .5) / D.n;
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="この本の行数の移り変わり"><path d="' + p + 'L' + W + ' ' + (H - 6) + 'L0 ' + (H - 6) + 'Z" fill="' + D.layers[b.l][1] + '" opacity=".85"/>' +
      '<line x1="' + cx + '" x2="' + cx + '" y1="2" y2="' + (H - 2) + '" stroke="#fff" stroke-width="2"/></svg>';
  }
  function sheet(k, keep) {
    var b = D.books[k], v = at(b, day), first = b.s[0][0], last = b.s[b.s.length - 1];
    picked = k;
    D.books.forEach(function (o) { o.el.classList.toggle('pick', o === b); });
    var h = '<h3>' + esc(b.t) + '</h3><dl><dt>棚の色</dt><dd>' + esc(D.layers[b.l][0]) + '</dd>' +
      '<dt>' + ja(day) + '</dt><dd>' + (v[0] ? num(v[0]) + '行' + (v[1] > 1 ? '<small>分冊 ' + v[1] + 'つを足した数</small>' : '') : day < first ? 'まだ棚に無い' : '棚に無い') + '</dd>' +
      '<dt>棚に入った日</dt><dd>' + ja(first) + '</dd>' + (last[1] === 0 && last[2] === 0 ? '<dt>消えた日</dt><dd>' + ja(last[0]) + '</dd>' : '') + '</dl>' + spark(b);
    if (b.u) h += '<a class="open" href="' + esc(b.u + (b.ch && day !== D.n - 1 ? '?d=' + iso(day) : '')) + '">' + (b.ch ? 'この本をひらく' : 'ひらく') + '</a>';
    else h += '<p class="shut">ひらけない本です。棚には、名前と厚さだけを並べています。</p>';
    $('sheetBody').innerHTML = h;
    if (!keep) { $('sheet').classList.add('on'); $('veil').classList.add('on'); $('sheet').focus(); }
  }
  function shut() { picked = null; $('sheet').classList.remove('on'); $('veil').classList.remove('on'); D.books.forEach(function (o) { o.el.classList.remove('pick'); }); }

  function nearest(ev) {
    var best = null, bd = 1e9, r = shelf.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    D.books.forEach(function (b, k) {
      if (b.el.style.opacity === '0') return;
      var l = parseFloat(b.el.style.left), t = parseFloat(b.el.style.top), w = parseFloat(b.el.style.width), h = parseFloat(b.el.style.height);
      if (y < t - 8 || y > t + h + 14) return;
      var d = x < l ? l - x : x > l + w ? x - l - w : 0;
      if (d < bd) { bd = d; best = k; }
    });
    return bd <= 22 ? best : null;
  }

  function start(data) {
    D = data; prepare(); rings();
    range.max = D.n - 1;
    var m = /[?&]d=(\d{4}-\d{2}-\d{2})/.exec(location.search), i0 = D.n - 1;
    if (m) { var d0 = Math.round((Date.parse(m[1] + 'T00:00:00Z') - Date.parse(D.first + 'T00:00:00Z')) / 864e5); if (d0 >= 0 && d0 < D.n) i0 = d0; }
    set(i0, false);
    range.addEventListener('input', function () { stop(); set(+range.value, true); });
    $('play').addEventListener('click', play);
    $('today').addEventListener('click', function () { stop(); set(D.n - 1, true); });
    shelf.addEventListener('click', function (ev) { var k = nearest(ev); if (k !== null) { stop(); sheet(k); } });
    $('list').addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (b) sheet(+b.dataset.k); });
    $('listbox').addEventListener('toggle', function () { if ($('listbox').open) list(); });
    $('veil').addEventListener('click', shut); $('sheetX').addEventListener('click', shut);
    document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape') shut(); });
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { layout(false); }, 80); });
    document.documentElement.dataset.ready = '1';
  }

  fetch('data/tana.json').then(function (r) { return r.json(); }).then(start).catch(function (e) {
    $('news').textContent = '棚のデータを読めませんでした。'; console.error(e);
  });
})();
