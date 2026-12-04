/* =====================================================================
   Gleba v17/v18 · serviços do trator
   - editar um serviço gravado: mover e apagar pontos, separar, unir quebras
     ou dois pontos quaisquer, apagar um trecho, trocar largura/implemento
   - retomar a gravação ligando ao ponto da pausa ou começando trecho novo
   - linhas da plantadeira (nº de linhas × espaçamento) desenhadas no trajeto
   - guia da próxima rua: linha paralela, ponto de início e desvio lateral
   v18: adicionar pontos e trechos na edição, área ao vivo, unir serviços,
   separar (em um ponto ou por dia), continuar gravando, menu ⋯ na lista e
   sugestão de união ao finalizar uma gravação na mesma área
   v19: guia por linha base (A-B no GPS, lado do piquete, linha do mapa),
   falhas do serviço dentro do piquete, linhas de plantio no replay
   Roda depois do gleba-v14.js e do gleba-v15.js e usa as funções deles.
   ===================================================================== */
(function () {
  if (typeof S === 'undefined' || !window.G14 || !G14.coverSeg) return;
  const G = window.G14;
  const css = t => document.head.insertAdjacentHTML('beforeend', '<style>' + t + '</style>');
  const n2 = v => parseFloat(String(v == null ? '' : v).replace(',', '.'));
  const PLANT = { plantar: 1 };

  // projeção local em metros (x = leste, y = norte), boa para a escala de uma fazenda
  function proj(g0) {
    const kx = 111320 * Math.cos(g0[1] * Math.PI / 180), ky = 110574;
    return { f: g => [(g[0] - g0[0]) * kx, (g[1] - g0[1]) * ky], i: p => [g0[0] + p[0] / kx, g0[1] + p[1] / ky] };
  }
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = a => Math.hypot(a[0], a[1]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const normSeg = (seg, n) => [0].concat([...new Set(seg || [])].filter(i => i > 0 && i < n).sort((a, b) => a - b));

  css(`
#edbar{position:absolute;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:7;display:none;flex-direction:column;gap:6px}
#edbar.on{display:flex}
#edInfo{display:flex;align-items:center;gap:8px;background:rgba(16,24,19,.92);color:#fff;border-radius:12px;padding:8px 8px 8px 12px;font-size:13px;line-height:1.3;box-shadow:0 2px 8px #0007}
#edInfo span{flex:1}#edInfo b{font-weight:700}
#edInfo button{flex:none;border:0;background:#ffffff26;color:#fff;border-radius:9px;padding:8px 11px;font-weight:700;font-size:13px}
#edInfo button:disabled{opacity:.35}
#edBtns{display:flex;gap:6px}
#edBtns .btn{flex:1 1 0;min-width:0;height:52px;padding:4px;border-radius:12px;box-shadow:0 2px 8px #0007;flex-direction:column;gap:3px;font-size:17px;line-height:1}
#edBtns .btn small{font-size:10px;font-weight:700;white-space:nowrap}
#edBtns .btn.wide{flex:1.6 1 0;flex-direction:row;font-size:15px;gap:6px}
#edBtns .btn.dn small{color:var(--dn)}
#hGd{display:none;align-items:center;gap:8px;margin-top:8px;padding-top:8px;border-top:1px solid #ffffff22;font-size:13px;line-height:1.25}
#hud.on #hGd.on{display:flex}#hud.min #hGd{display:none!important}
#hGdT{flex:1}#hGdT b{font-size:17px;display:inline;color:#ffe066}#hGdT b.ok{color:#7dffb0}
#hGd button{background:#ffffff26!important;padding:7px 10px!important;font-size:13px}
body.v17ed #coord,body.v17ed #live{visibility:hidden!important}
#rowsRow{display:none}#rowsRow.on{display:flex}
`);

  /* =========================================================
     1. LINHAS DA PLANTADEIRA (nº de linhas × espaçamento)
     ========================================================= */
  $('wid').closest('.row').insertAdjacentHTML('afterend', '<div class="row" id="rowsRow"><div><label>Nº de linhas</label><input id="rowN" type="number" inputmode="numeric" min="0" step="1" placeholder="ex.: 4"></div><div><label>Espaçamento (cm)</label><input id="rowE" type="number" inputmode="decimal" min="0" step="1" placeholder="ex.: 75"></div></div>');
  const curImpl = () => S.impls.find(x => x.id === ($('implSel') ? $('implSel').value : ''));
  function rowsVis() { const i = curImpl(); $('rowsRow').classList.toggle('on', !!(PLANT[$('opType').value] || (i && i.lin))); }
  function rowsToWid() { const n = Math.round(n2($('rowN').value)), e = n2($('rowE').value); if (n > 1 && e > 0) $('wid').value = +(n * e / 100).toFixed(2); }
  $('rowN').oninput = rowsToWid; $('rowE').oninput = rowsToWid;
  $('opType').addEventListener('change', rowsVis);
  window.G17impl = i => { if (i) { $('rowN').value = i.lin || ''; $('rowE').value = i.esp || ''; } rowsVis(); };
  window.G17rows = () => {
    if (!$('rowsRow').classList.contains('on')) return null;
    const n = Math.round(n2($('rowN').value)), e = n2($('rowE').value);
    return n > 1 && e > 0 ? { n, e: e / 100 } : null;
  };
  G17impl(curImpl());

  const BB = new WeakMap();
  function bboxOf(tr) { let c = BB.get(tr); if (c && c.n === tr.length) return c.b; let b = [180, 90, -180, -90]; tr.forEach(q => { b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])]; }); BB.set(tr, { n: tr.length, b }); return b; }
  function onScr(tr) { const b = bboxOf(tr), a = sp(b[0], b[3]), z = sp(b[2], b[1]); return !(z[0] < -60 || a[0] > W + 60 || a[1] > H + 60 || z[1] < -60); }
  // desenha cada linha de plantio deslocada do centro do trajeto
  function drawRowsOf(tr, seg, rows, m) {
    if (!rows || !(rows.n > 1) || !(rows.e > 0) || tr.length < 2) return;
    const e = rows.e / m; if (e < 6 || !onScr(tr)) return;
    const offs = []; for (let i = 0; i < rows.n; i++) offs.push((i - (rows.n - 1) / 2) * e);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    G.segRanges(tr.length, seg).forEach(([a, z]) => {
      const s = [];
      for (let i = a; i <= z; i++) { const p = sp(tr[i][0], tr[i][1]); if (!s.length || Math.hypot(p[0] - s[s.length - 1][0], p[1] - s[s.length - 1][1]) >= 1.5) s.push(p); }
      if (s.length < 2) return;
      const nr = s.map((p, k) => { const d = unit(sub(s[Math.min(s.length - 1, k + 1)], s[Math.max(0, k - 1)])); return [-d[1], d[0]]; });
      const stroke = (col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); offs.forEach(o => s.forEach((p, k) => { const X = p[0] + nr[k][0] * o, Y = p[1] + nr[k][1] * o; k ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); })); ctx.stroke(); };
      stroke('rgba(0,0,0,.4)', 2.4); stroke('rgba(255,255,255,.92)', 1.1);
    });
    ctx.restore();
  }

  /* =========================================================
     2. RETOMAR DEPOIS DA PAUSA: ligar ao último ponto ou não
     ========================================================= */
  $('hPz').onclick = async () => {
    if (!T) return;
    if (!T.pause) { T.pause = true; T.pauseAt = Date.now(); $('hPz').textContent = 'Retomar'; G.hudSet(); return; }
    let join = false;
    const L = T.pts[T.pts.length - 1];
    if (L && T.mode === 'gps') {
      const d = me ? dist(L, [me.lng, me.lat]) : null, near = d == null || d <= Math.max(8, T.width * 2);
      const o = [['join', '↩ Ligar ao ponto da pausa' + (near ? ' (recomendado)' : '')], ['new', '✂ Começar trecho novo' + (near ? '' : ' (recomendado)')]];
      if (!near) o.reverse();
      const c = await pickArea('Retomar a gravação' + (d != null ? ' · você está a ' + fmtD(d) + ' do ponto da pausa' : ''), o);
      if (!c || !T || !T.pause) return;
      join = c === 'join';
    }
    T.pausedMs += Date.now() - T.pauseAt; T.pause = false; T.gap = !join; T.join = join; T.cand = null;
    $('hPz').textContent = 'Pausar'; G.hudSet();
    if (join) toast('O trajeto continua ligado ao ponto da pausa.');
  };

  /* =========================================================
     3. GUIA DA PRÓXIMA RUA
     ========================================================= */
  $('hWarn').insertAdjacentHTML('afterend', '<div id="hGd"><span id="hGdT"></span><button id="hGdF" title="Trocar o lado da próxima rua">⇄ Lado</button><button id="hGdO">Guia ▾</button></div>');
  const guideOn = () => S.guide !== false;
  $('hGdO').onclick = guideMenu;
  $('hGdF').onclick = () => {
    if (!T) return;
    if (T.abMark) return abMarkB();
    T.gFlip = !T.gFlip; GD = null; draw();
  };
  let GD = null; // cache do cálculo

  // divide em passadas nas manobras de cabeceira (mesma ideia do desenho do v14)
  function passes(pl, seg, n) {
    const out = [];
    G.segRanges(n, seg).forEach(([a, z]) => {
      let s = a, last = a, rx = null, ry = null;
      for (let i = a + 1; i <= z; i++) {
        const d = sub(pl[i], pl[last]), L = len(d);
        if (L < 4 && i < z) continue;
        if (!L) continue;
        const u = mul(d, 1 / L);
        if (rx != null && u[0] * rx + u[1] * ry < -.1) { out.push([s, last]); s = last; rx = u[0]; ry = u[1]; }
        else if (rx == null) { rx = u[0]; ry = u[1]; }
        else { rx = rx * .75 + u[0] * .25; ry = ry * .75 + u[1] * .25; const k = Math.hypot(rx, ry) || 1; rx /= k; ry /= k; }
        last = i;
      }
      out.push([s, z]);
    });
    return out;
  }
  function simplify(p, tol) { // Douglas-Peucker
    if (p.length < 3) return p.slice();
    const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1;
    const st = [[0, p.length - 1]];
    while (st.length) {
      const [a, b] = st.pop(), ab = sub(p[b], p[a]), L = len(ab) || 1e-9; let mx = 0, mi = -1;
      for (let i = a + 1; i < b; i++) { const d = Math.abs(ab[0] * (p[i][1] - p[a][1]) - ab[1] * (p[i][0] - p[a][0])) / L; if (d > mx) { mx = d; mi = i; } }
      if (mx > tol) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
    }
    return p.filter((q, i) => keep[i]);
  }
  function offsetLine(p, off) {
    return p.map((q, k) => {
      const d1 = k > 0 ? unit(sub(q, p[k - 1])) : null, d2 = k < p.length - 1 ? unit(sub(p[k + 1], q)) : null;
      const d = unit(d1 && d2 ? add(d1, d2) : (d1 || d2)), nl = [-d[1], d[0]];
      let c = 1; if (d1 && d2) c = Math.max(.5, dot(nl, [-d1[1], d1[0]])); // mantém a distância nas curvas
      return add(q, mul(nl, off / c));
    });
  }
  function guideCalc() {
    if (!T || !guideOn()) return null;
    const bs = T.base, all = bs ? bs.tr.concat(T.pts) : T.pts, sg = bs ? bs.seg.concat((T.seg || [0]).map(x => x + bs.tr.length)) : T.seg;
    if (all.length < 6) return null;
    const key = all.length + ':' + (sg || []).length + ':' + !!T.gFlip + ':' + T.width;
    if (GD && GD.key === key) return GD;
    const P = proj(all[0]), pl = all.map(P.f), ps = passes(pl, sg, pl.length);
    const plen = ([a, b]) => len(sub(pl[b], pl[a]));
    const done = ps.slice(0, -1).filter(r => plen(r) >= 15);
    if (!done.length) return (GD = { key, none: 1 });
    const r = done[done.length - 1], q = done.length > 1 ? done[done.length - 2] : null;
    const line = simplify(pl.slice(r[0], r[1] + 1), .5), A = line[0], B = line[line.length - 1], d = unit(sub(B, A)), nl = [-d[1], d[0]];
    let side = 0;
    if (q) { const s = dot(sub(add(A, B), add(pl[q[0]], pl[q[1]])), nl) / 2; if (Math.abs(s) > T.width * .3) side = Math.sign(s); }
    if (!side) { const s = dot(sub(pl[pl.length - 1], B), nl); side = Math.abs(s) > 1 ? Math.sign(s) : 1; }
    if (T.gFlip) side = -side;
    const g = offsetLine(line, side * T.width), dA = unit(sub(g[1], g[0])), dB = unit(sub(g[g.length - 1], g[g.length - 2]));
    const ext = [sub(g[0], mul(dA, 20))].concat(g, [add(g[g.length - 1], mul(dB, 20))]);
    GD = { key, P, gl: ext, geo: ext.map(P.i), st: P.i(g[g.length - 1]), stl: g[g.length - 1], dir: mul(dB, -1), d };
    return GD;
  }
  // distância lateral (com sinal) até a guia, no sentido em que o trator anda
  function guideDev(gd) {
    if (!me) return null;
    const p = gd.P.f([me.lng, me.lat]); let best = null;
    for (let k = 1; k < gd.gl.length; k++) {
      const a = gd.gl[k - 1], ab = sub(gd.gl[k], a), L2 = dot(ab, ab) || 1e-9, t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2)), c = add(a, mul(ab, t)), dd = len(sub(p, c));
      if (!best || dd < best.dd) best = { dd, side: Math.sign(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) || 1, dir: unit(ab) };
    }
    const tr = T.pts, n = tr.length; let h = null;
    for (let k = n - 2; k >= Math.max(0, n - 12); k--) { const v = sub(gd.P.f(tr[n - 1]), gd.P.f(tr[k])); if (len(v) > 3) { h = unit(v); break; } }
    const al = h ? dot(h, best.dir) : 0;
    return { dd: best.dd, toSt: len(sub(p, gd.stl)), aligned: Math.abs(al) > .75, left: best.side * Math.sign(al || 1) > 0 };
  }
  function guideHud() {
    const on = !!T, el = $('hGd'); el.classList.toggle('on', on); if (!on) return;
    $('hGdO').textContent = guideOn() ? 'Guia ▾' : 'Ligar guia'; $('hGdF').style.display = guideOn() ? '' : 'none'; $('hGdF').textContent = '⇄ Lado';
    if (!guideOn()) { $('hGdT').textContent = 'Guia da próxima rua desligada'; return; }
    if (T.abMark) { $('hGdF').textContent = '📍 Marcar B'; $('hGdT').innerHTML = 'A marcado. Ande em linha reta e toque em <b>Marcar B</b>' + (me ? ' · ' + fmtD(dist(T.abMark, [me.lng, me.lat])) : ''); return; }
    if (T.ab) return abHud();
    const gd = guideCalc();
    if (!gd || gd.none) { $('hGdT').textContent = 'Guia: aparece ao terminar a primeira rua'; $('hGdF').style.display = 'none'; return; }
    const v = T.mode === 'gps' && !T.pause ? guideDev(gd) : null;
    if (!v) { $('hGdT').innerHTML = 'Próxima rua: linha tracejada · início em ▶'; return; }
    if (v.aligned && v.dd < T.width * 2.5) {
      const ok = v.dd < .3;
      $('hGdT').innerHTML = ok ? '<b class="ok">✓ Na linha</b>' : '<b>' + (v.left ? 'Vire →' : '← Vire') + ' ' + fmt(v.dd, v.dd < 10 ? 1 : 0) + ' m</b>';
    } else $('hGdT').innerHTML = 'Início da próxima rua: <b>' + fmtD(v.toSt) + '</b>';
  }
  // ===== linha base: as ruas ficam paralelas a ela, a cada largura útil =====
  function abSet(c, edge, name) { // c = linha em [lng, lat]
    const P = proj(c[0]); let pl = c.map(P.f);
    if (pl.length === 2) { const d = unit(sub(pl[1], pl[0])); pl = [sub(pl[0], mul(d, 400)), add(pl[1], mul(d, 400))]; } // reta: prolonga
    T.ab = { c: c.map(q => [q[0], q[1]]), edge: !!edge, name, P, pl }; T.abMark = null; GD = null;
    toast('Guia pela linha base: ' + name + '.'); guideHud(); draw();
  }
  function abRestore(d) { if (d && d.c && d.c.length > 1 && T) { abSet(d.c, d.edge, d.name); } }
  function abNear(p) { // ponto mais perto na linha base, lado e direção
    const pl = T.ab.pl; let b = null;
    for (let k = 1; k < pl.length; k++) {
      const a = pl[k - 1], ab = sub(pl[k], a), L2 = dot(ab, ab) || 1e-9, t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2)), c = add(a, mul(ab, t)), dd = len(sub(p, c));
      if (!b || dd < b.dd) b = { dd, sd: Math.sign(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) || 1, dir: unit(ab) };
    }
    return b;
  }
  function abTarget() { // rua mais perto do trator (ou da última posição gravada)
    const W = T.width, g = me ? [me.lng, me.lat] : T.pts[T.pts.length - 1]; if (!g) return null;
    const p = T.ab.P.f(g), b = abNear(p), d = b.dd * b.sd, o0 = T.ab.edge ? W / 2 : 0;
    let k, off;
    if (T.ab.edge) { k = Math.max(0, Math.round((Math.abs(d) - o0) / W)); off = (d < 0 ? -1 : 1) * (o0 + k * W); }
    else { k = Math.round(d / W); off = k * W; }
    return { p, b, d, off, k, n: T.ab.edge ? k + 1 : Math.abs(k) + 1, e: d - off };
  }
  function abHud() {
    const t = abTarget(); $('hGdF').style.display = 'none';
    if (!t) { $('hGdT').textContent = 'Guia pela linha base: ' + T.ab.name; return; }
    const tr = T.pts, n = tr.length; let h = null;
    for (let k = n - 2; k >= Math.max(0, n - 12); k--) { const v = sub(T.ab.P.f(tr[n - 1]), T.ab.P.f(tr[k])); if (len(v) > 3) { h = unit(v); break; } }
    const al = h ? dot(h, t.b.dir) : 0, ae = Math.abs(t.e);
    if (T.mode !== 'gps' || T.pause || Math.abs(al) < .75) { $('hGdT').innerHTML = 'Linha base · rua mais perto: <b>' + t.n + 'ª</b> (' + fmt(ae, 1) + ' m dela)'; return; }
    const left = Math.sign(t.e || 1) * Math.sign(al) > 0;
    $('hGdT').innerHTML = (t.n + 'ª rua · ') + (ae < .3 ? '<b class="ok">✓ Na linha</b>' : '<b>' + (left ? 'Vire →' : '← Vire') + ' ' + fmt(ae, 1) + ' m</b>');
  }
  function abDraw(m) {
    const t = abTarget(); if (!t) return;
    const path = o => offsetLine(T.ab.pl, o).map(T.ab.P.i).map(g => sp(g[0], g[1]));
    const line = (s) => { ctx.beginPath(); s.forEach((q, k) => k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); };
    ctx.save(); ctx.lineJoin = 'round';
    line(path(0)); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 5]); ctx.stroke(); ctx.setLineDash([]);
    [-1, 1].forEach(j => { const o = t.off + j * T.width; if (T.ab.edge && Math.sign(o || 1) !== Math.sign(t.off || 1)) return; line(path(o)); ctx.strokeStyle = 'rgba(255,224,102,.45)'; ctx.lineWidth = 1.5; ctx.setLineDash([8, 8]); ctx.stroke(); });
    const cur = path(t.off);
    line(cur); ctx.setLineDash([]); ctx.globalAlpha = .18; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(4, T.width / m); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.setLineDash([12, 9]); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 5; ctx.stroke(); ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
  }
  function abMarkB() {
    if (!me) return toast('Sem posição do GPS.');
    const B = [me.lng, me.lat];
    if (dist(T.abMark, B) < 10) return toast('Ande pelo menos 10 m em linha reta antes de marcar B.');
    const A = T.abMark; T.abMark = null; abSet([A, B], T.abEdge, 'A-B marcada');
  }
  function lineDist(c, g) { const P = proj(g); let m = Infinity; for (let i = 1; i < c.length; i++) { const a = P.f(c[i - 1]), ab = sub(P.f(c[i]), a), L2 = dot(ab, ab) || 1e-9, t = Math.max(0, Math.min(1, dot(mul(a, -1), ab) / L2)); m = Math.min(m, len(add(a, mul(ab, t)))); } return m; }
  async function guideMenu() {
    if (!T) return;
    if (!guideOn()) { S.guide = true; save(); GD = null; guideHud(); draw(); return; }
    const op = [['auto', '↻ Pela última rua gravada' + (!T.ab ? ' ✓' : '')], ['ab', '📍 Marcar A e B andando (GPS)'], ['pq', '▱ Lado do piquete mais perto'], ['ln', '〰 Uma linha do mapa (tubulação, terraço…)']];
    if (!T.ab) op.push(['flip', '⇄ Trocar o lado da próxima rua']);
    op.push(['off', '✕ Desligar a guia']);
    const c = await pickArea('Guia das ruas', op);
    if (!c || !T) return;
    if (c === 'off') { S.guide = false; save(); }
    if (c === 'flip') { T.gFlip = !T.gFlip; }
    if (c === 'auto') { T.ab = null; T.abMark = null; }
    GD = null;
    if (c === 'ab' || c === 'pq' || c === 'ln') {
      let base = null, name = '';
      const here = me ? [me.lng, me.lat] : T.pts[T.pts.length - 1];
      if (c === 'pq') {
        if (!here) return toast('Sem posição do GPS.');
        let b = null;
        S.paddocks.filter(q => q.kind !== 'e' && q.c && q.c.length > 2).forEach(q => {
          const P = proj(here), h = [0, 0];
          q.c.forEach((v, i) => { const a = P.f(v), z = P.f(q.c[(i + 1) % q.c.length]), ab = sub(z, a), L2 = dot(ab, ab) || 1e-9, t = Math.max(0, Math.min(1, dot(sub(h, a), ab) / L2)), dd = len(sub(h, add(a, mul(ab, t)))); if (!b || dd < b.dd) b = { dd, c: [v, q.c[(i + 1) % q.c.length]], name: 'lado do ' + (q.name || 'piquete') }; });
        });
        if (!b) return toast('Não há piquete desenhado.');
        base = b.c; name = b.name;
      }
      if (c === 'ln') {
        const ls = (S.lines || []).map(l => [l, l.name || 'Linha']).concat((S.restr || []).filter(r => r.line && r.c && r.c.length > 1).map(r => [r, r.name || 'Linha restrita']))
          .filter(([l]) => l.c && l.c.length > 1).map(([l, n]) => ({ l, n, d: here ? lineDist(l.c, here) : 0 })).sort((a, b) => a.d - b.d).slice(0, 15);
        if (!ls.length) return toast('Não há linhas desenhadas no mapa.');
        const id = await pickArea('Escolha a linha base', ls.map(x => [x.l.id, x.n + (here ? ' · ' + fmtD(x.d) : '')]));
        const x = ls.find(q => q.l.id === id); if (!x || !T) return;
        base = x.l.c; name = x.n;
      }
      const e = await pickArea('Essa linha é…', [['edge', 'A borda (cerca, terraço): a 1ª rua passa a meia largura dela'], ['center', 'O centro da 1ª rua']]);
      if (!e || !T) return;
      if (c === 'ab') {
        if (!here) return toast('Sem posição do GPS.');
        T.abMark = here; T.abEdge = e === 'edge'; T.ab = null; toast('Ponto A marcado. Ande em linha reta e toque em Marcar B.');
      } else abSet(base, e === 'edge', name);
    }
    guideHud(); draw();
  }

  const _tk = tick; tick = function () { _tk(); try { guideHud(); } catch (e) { console.error(e); } };

  function drawGuide(m) {
    if (!T || window.PRN || !guideOn()) return;
    if (T.ab) return abDraw(m);
    const gd = guideCalc(); if (!gd || gd.none) return;
    const s = gd.geo.map(g => sp(g[0], g[1]));
    ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    ctx.globalAlpha = .18; ctx.strokeStyle = '#fff'; ctx.lineWidth = Math.max(4, T.width / m);
    ctx.beginPath(); s.forEach((p, k) => k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])); ctx.stroke();
    ctx.globalAlpha = 1; ctx.setLineDash([12, 9]);
    ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.setLineDash([]);
    // ponto de início com a seta no sentido da próxima rua
    const p = sp(gd.st[0], gd.st[1]), a = Math.atan2(-gd.dir[1], gd.dir[0]);
    ctx.translate(p[0], p[1]);
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, 7); ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = '#14201a'; ctx.stroke();
    ctx.rotate(a); ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-4, -6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fillStyle = '#14201a'; ctx.fill();
    ctx.restore();
  }

  /* =========================================================
     4. EDITAR UM SERVIÇO GRAVADO
     ========================================================= */
  let EO = null;
  document.getElementById('mapw').insertAdjacentHTML('beforeend', '<div id="edbar"><div id="edInfo"><span id="edT"></span><button id="edU" title="Desfazer">↶</button></div><div id="edBtns"></div></div>');
  const B = (ic, l, a, cls) => '<button type="button" class="btn ' + (cls || '') + '" data-ea="' + a + '"><span>' + ic + '</span><small>' + l + '</small></button>';

  function edOpen(o) {
    if (T) return toast('Finalize a gravação antes.');
    if (!o || !o.track || o.track.length < 2) return toast('Este serviço não tem trajeto para editar.');
    if (typeof FL !== 'undefined' && FL) flClose();
    if (typeof cancelDraw === 'function') cancelDraw();
    $('rpX') && $('rpl').classList.contains('on') && $('rpX').click();
    EO = { o, tr: o.track.map(q => q.slice()), seg: normSeg(o.seg, o.track.length), meta: { type: o.type, impl: o.impl || '', oper: o.oper || '', width: o.width, rows: o.rows ? { n: o.rows.n, e: o.rows.e } : null, color: o.color || '' }, sel: null, brk: null, act: null, hist: [], dirty: false };
    window.EDO = o;
    $('v17u').classList.remove('on');
    if (typeof sheet === 'function' && window._sh !== 0) { EO.sh = 1; sheet(0); }
    fitPts(o.track.map(q => [q[0], q[1]]));
    document.body.classList.add('v17ed'); $('edbar').classList.add('on'); edBar(); draw();
  }
  function edClose() {
    if (!EO) return;
    if (EO.sh && typeof sheet === 'function') sheet(1);
    EO = null; window.EDO = null; document.body.classList.remove('v17ed'); $('edbar').classList.remove('on'); render(); draw();
  }
  function edStats() { const e = EO; if (!e.st || e.st.v !== e.ver) e.st = Object.assign(G.coverSeg(e.tr, e.seg, e.meta.width, 2500), { v: e.ver }); return e.st; }
  function snap() { EO.ver = (EO.ver || 0) + 1; EO.hist.push({ tr: EO.tr.map(q => q.slice()), seg: EO.seg.slice(), meta: JSON.parse(JSON.stringify(EO.meta)) }); if (EO.hist.length > 60) EO.hist.shift(); EO.dirty = true; }
  function undo() { const h = EO.hist.pop(); if (!h) return; EO.ver = (EO.ver || 0) + 1; EO.tr = h.tr; EO.seg = h.seg; EO.meta = h.meta; EO.sel = EO.brk = EO.act = null; EO.dirty = EO.hist.length > 0; edBar(); draw(); }
  const segOf = i => { let k = 0; EO.seg.forEach((s, j) => { if (s <= i) k = j; }); return k; };
  const segEnd = k => (k + 1 < EO.seg.length ? EO.seg[k + 1] : EO.tr.length) - 1;

  function edBar() {
    const e = EO; if (!e) return;
    const nb = e.seg.length - 1, t = $('edT'), b = $('edBtns');
    $('edU').disabled = !e.hist.length;
    if (e.act) {
      const ad = e.act === 'add' ? (e.addBefore ? 'no começo do trecho' : 'depois do ponto amarelo') : '';
      t.innerHTML = { move: '<b>Mover:</b> toque no novo local do ponto.', join: '<b>Unir:</b> toque no outro ponto. Os dois ficam ligados por uma linha.', cut: '<b>Apagar até:</b> toque no ponto final do trecho a apagar.', add: '<b>Adicionar pontos:</b> cada toque põe um ponto ' + ad + '.', newseg: '<b>Novo trecho:</b> toque no mapa ao longo do caminho' + (e.nsN ? ' (' + e.nsN + ' ponto' + (e.nsN > 1 ? 's' : '') + ')' : '') + '.' }[e.act];
      b.innerHTML = e.act === 'add' || e.act === 'newseg' ? '<button type="button" class="btn pri wide" data-ea="noact">✓ Pronto</button>' : B('✕', 'Cancelar', 'noact', 'wide');
    } else if (e.sel != null) {
      const k = segOf(e.sel);
      t.innerHTML = 'Ponto ' + (e.sel + 1) + ' de ' + e.tr.length + ' · trecho ' + (k + 1) + ' de ' + e.seg.length + '. Toque fora para soltar.';
      b.innerHTML = B('✥', 'Mover', 'move') + B('＋', 'Pontos', 'add') + B('🔗', 'Unir com…', 'join') + B('✂', 'Separar…', 'split') + B('🗑', 'Apagar…', 'erase', 'dn');
    } else if (e.brk != null) {
      const a = e.tr[e.brk - 1], c = e.tr[e.brk];
      t.innerHTML = 'Quebra de <b>' + fmtD(dist(a, c)) + '</b> entre os trechos ' + (segOf(e.brk - 1) + 1) + ' e ' + (segOf(e.brk) + 1) + '.';
      b.innerHTML = B('🔗', 'Unir a quebra', 'joinbrk', 'wide') + B('✕', 'Soltar', 'nosel');
    } else {
      const st = edStats();
      t.innerHTML = '<b>' + ha(st.areaU) + '</b> efetivos · <b>' + ha(st.areaT) + '</b> total · ' + e.tr.length + ' pontos' + (nb ? ' · <b>' + nb + '</b> quebra' + (nb > 1 ? 's' : '') : '') + '<br><small style="opacity:.75">Toque num ponto ou numa quebra para editar.</small>';
      b.innerHTML = B('⚙', 'Dados', 'meta') + B('＋', 'Trecho', 'newseg') + B('✕', 'Cancelar', 'cancel', 'dn') + '<button type="button" class="btn pri wide" data-ea="save">✓ Salvar</button>';
    }
  }
  $('edU').onclick = () => EO && undo();
  $('edBtns').onclick = async ev => {
    const btn = ev.target.closest('[data-ea]'); if (!btn || !EO) return;
    const a = btn.dataset.ea, e = EO;
    if (a === 'noact') { if (e.act === 'newseg' && e.nsN === 1) { e.tr.pop(); e.seg = normSeg(e.seg, e.tr.length); e.hist.pop(); e.ver++; toast('Um trecho precisa de 2 pontos ou mais.'); } e.act = null; }
    if (a === 'nosel') { e.sel = e.brk = null; }
    if (a === 'move' || a === 'join' || a === 'cut') e.act = a;
    if (a === 'add') { const k = segOf(e.sel); e.addBefore = e.sel === e.seg[k] && segEnd(k) > e.sel; e.act = 'add'; }
    if (a === 'newseg') { e.act = 'newseg'; e.nsN = 0; e.sel = e.brk = null; }
    if (a === 'split') {
      const i = e.sel;
      const c = await pickArea('Separar no ponto ' + (i + 1), [['brk', '✂ Só quebrar a linha aqui'], ['op', '⧉ Virar outro serviço daqui em diante']]);
      if (!c || !EO) return;
      if (i >= e.tr.length - 1) toast('Este é o último ponto: não há nada depois dele.');
      else if (c === 'brk') {
        if (e.seg.includes(i + 1)) toast('Este ponto já é o fim de um trecho.');
        else { snap(); e.seg = normSeg(e.seg.concat(i + 1), e.tr.length); e.sel = null; toast('Linha quebrada depois deste ponto.'); }
      } else {
        if (i < 1) { toast('Escolha um ponto mais adiante: o primeiro serviço ficaria sem trajeto.'); return; }
        if (e.dirty && !confirm('As outras alterações deste serviço também serão salvas. Continuar?')) return;
        const o = e.o; if (!edCommit()) return; edClose();
        undoBar('Serviço separado em dois.', splitOp(o, [i + 1]));
        return;
      }
    }
    if (a === 'erase') {
      const k = segOf(e.sel), n = segEnd(k) - e.seg[k] + 1;
      const c = await pickArea('Apagar', [['del', '• Só este ponto'], ['cut', '⌫ Daqui até outro ponto…'], ['delseg', '▭ O trecho ' + (k + 1) + ' inteiro (' + n + ' pontos)']]);
      if (!c || !EO) return;
      if (c === 'cut') e.act = 'cut';
      else return $('edBtns').onclick({ target: { closest: () => ({ dataset: { ea: c } }) } });
    }
    if (a === 'del') { if (e.tr.length <= 2) toast('O serviço precisa de pelo menos 2 pontos.'); else { snap(); delRange(e.sel, e.sel, false); e.sel = null; } }
    if (a === 'delseg') {
      const k = segOf(e.sel), s0 = e.seg[k], s1 = segEnd(k);
      if (e.seg.length < 2) toast('Este é o único trecho. Para apagar tudo, exclua o serviço.');
      else { snap(); delRange(s0, s1, false); e.sel = null; toast('Trecho apagado. Use ↶ para desfazer.'); }
    }
    if (a === 'joinbrk') { snap(); e.seg = e.seg.filter(s => s !== e.brk); e.brk = null; toast('Quebra unida.'); }
    if (a === 'meta') await metaDlg();
    if (a === 'cancel') { if (!e.dirty || confirm('Descartar as alterações deste serviço?')) return edClose(); }
    if (a === 'save') return edSave();
    edBar(); draw();
  };
  // apaga os pontos de a até b; com brk, deixa uma quebra no lugar
  function delRange(a, b, brk) {
    const e = EO, n = b - a + 1;
    e.tr.splice(a, n);
    let s = e.seg.map(x => x > b ? x - n : (x > a ? a : x));
    if (brk && a > 0 && a < e.tr.length) s.push(a);
    e.seg = normSeg(s, e.tr.length);
  }
  // liga o ponto i ao j: o que estiver entre eles sai e a linha fica contínua
  function joinPts(i, j) {
    const e = EO, a = Math.min(i, j), b = Math.max(i, j), mid = b - a - 1;
    if (a === b) return toast('Escolha outro ponto.');
    if (mid > 0 && !confirm('Ligar estes dois pontos remove ' + mid + ' ponto(s) que estão entre eles no trajeto. Continuar?')) return;
    snap();
    if (mid > 0) { e.tr.splice(a + 1, mid); e.seg = e.seg.map(x => x > a + mid ? x - mid : (x > a ? a + 1 : x)); }
    e.seg = normSeg(e.seg.filter(x => x !== a + 1), e.tr.length);
    toast('Pontos unidos.');
  }
  async function metaDlg() {
    const v = EO.meta, r = await ask('Dados do serviço', [
      { k: 'type', l: 'Serviço', s: Object.keys(NOME).map(k => [k, NOME[k]]), v: v.type },
      { k: 'impl', l: 'Implemento', v: v.impl }, { k: 'oper', l: 'Operador', v: v.oper },
      { k: 'width', l: 'Largura útil (m)', v: String(v.width).replace('.', ',') },
      { k: 'rn', l: 'Nº de linhas (plantadeira, opcional)', v: v.rows ? v.rows.n : '' },
      { k: 're', l: 'Espaçamento entre linhas (cm, opcional)', v: v.rows ? String(+(v.rows.e * 100).toFixed(1)).replace('.', ',') : '' },
      { k: 'color', l: 'Cor do trajeto', c: 1, v: v.color || COR[v.type] || '#e5c317' }]);
    if (!r) return;
    const rn = Math.round(n2(r.rn)), re = n2(r.re);
    let w = n2(r.width); if (!(w > 0) && rn > 1 && re > 0) w = +(rn * re / 100).toFixed(2);
    if (!(w > 0)) return toast('Informe a largura útil.');
    snap();
    Object.assign(v, { type: r.type, impl: r.impl.trim(), oper: r.oper.trim(), width: w, rows: rn > 1 && re > 0 ? { n: rn, e: re / 100 } : null, color: r.color });
  }
  function edSave() { if (!edCommit()) return; const o = EO.o; edClose(); toast('Serviço atualizado: ' + ha(o.area) + ' efetivos · ' + ha(o.areaT) + ' no total'); }
  function edCommit() {
    const e = EO, o = e.o;
    if (e.tr.length < 2) { toast('O serviço precisa de pelo menos 2 pontos.'); return false; }
    o.track = e.tr; const sg = normSeg(e.seg, e.tr.length); if (sg.length > 1) o.seg = sg; else delete o.seg;
    const m = e.meta; o.type = m.type; o.impl = m.impl; o.oper = m.oper; o.width = m.width; o.color = m.color;
    if (m.rows) o.rows = m.rows; else delete o.rows;
    G.opRecalc(o); o.edited = Date.now();
    save(); return true;
  }
  // novo ponto, com hora e velocidade coerentes com o vizinho
  function mkPt(g, ref, t) { return [+g[0].toFixed(7), +g[1].toFixed(7), Math.round(t), ref && ref[3] != null ? ref[3] : 0]; }
  const tGo = (a, b) => Math.max(1000, dist(a, b) / 1.5 * 1000);

  // toque no mapa durante a edição
  function edHit(x, y) {
    const e = EO; let bi = -1, bd = 22;
    for (let i = 0; i < e.tr.length; i++) { const s = sp(e.tr[i][0], e.tr[i][1]), d = Math.hypot(s[0] - x, s[1] - y); if (d < bd) { bd = d; bi = i; } }
    let bk = null, kd = 22;
    e.seg.forEach(k => {
      if (!k) return;
      const a = sp(e.tr[k - 1][0], e.tr[k - 1][1]), c = sp(e.tr[k][0], e.tr[k][1]), ab = sub(c, a), L2 = dot(ab, ab) || 1e-9, t = Math.max(0, Math.min(1, dot(sub([x, y], a), ab) / L2));
      const d = len(sub([x, y], add(a, mul(ab, t)))) - (t > .25 && t < .75 ? 8 : 0);
      if (d < kd) { kd = d; bk = k; }
    });
    if (bk != null && (bi < 0 || kd < bd - 4)) return { brk: bk };
    return bi >= 0 ? { pt: bi } : null;
  }
  function edTap(x, y) {
    const e = EO, h = edHit(x, y);
    if (e.act === 'move') { snap(); const g = ll(x, y); e.tr[e.sel][0] = +g[0].toFixed(7); e.tr[e.sel][1] = +g[1].toFixed(7); e.act = null; }
    else if (e.act === 'join') { if (!h || h.pt == null) return toast('Toque num ponto do trajeto.'); joinPts(e.sel, h.pt); e.act = null; e.sel = null; }
    else if (e.act === 'cut') {
      if (!h || h.pt == null) return toast('Toque num ponto do trajeto.');
      const a = Math.min(e.sel, h.pt), b = Math.max(e.sel, h.pt), n = b - a + 1;
      if (e.tr.length - n < 2) return toast('O serviço precisa ficar com pelo menos 2 pontos.');
      if (confirm('Apagar ' + n + ' ponto(s) deste trecho do trajeto?')) { snap(); delRange(a, b, true); }
      e.act = null; e.sel = null;
    }
    else if (e.act === 'add') {
      snap(); const g = ll(x, y), i = e.sel, r = e.tr[i];
      if (e.addBefore) { e.tr.splice(i, 0, mkPt(g, r, r[2] - tGo(g, r))); e.seg = e.seg.map(s => s > i ? s + 1 : s); }
      else { const nx = e.tr[i + 1], inSeg = nx && !e.seg.includes(i + 1); e.tr.splice(i + 1, 0, mkPt(g, r, inSeg ? (r[2] + nx[2]) / 2 : r[2] + tGo(r, g))); e.seg = e.seg.map(s => s > i ? s + 1 : s); e.sel = i + 1; }
    }
    else if (e.act === 'newseg') {
      snap(); const g = ll(x, y), L = e.tr[e.tr.length - 1];
      e.tr.push(mkPt(g, L, L[2] + (e.nsN ? tGo(L, g) : 60000)));
      if (!e.nsN) e.seg = normSeg(e.seg.concat(e.tr.length - 1), e.tr.length);
      e.nsN++;
    }
    else if (h && h.pt != null) { e.sel = h.pt; e.brk = null; }
    else if (h && h.brk != null) { e.brk = h.brk; e.sel = null; }
    else { e.sel = null; e.brk = null; }
    edBar(); draw();
  }
  const _tap = tap;
  tap = function (x, y) { if (EO) return edTap(x, y); return _tap(x, y); };

  function drawEdit(m) {
    if (!EO || window.PRN) return;
    const e = EO, tr = e.tr, col = e.meta.color || COR[e.meta.type] || '#e5c317', rg = G.segRanges(tr.length, e.seg);
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    const line = () => { ctx.beginPath(); rg.forEach(([a, z]) => { for (let i = a; i <= z; i++) { const s = sp(tr[i][0], tr[i][1]); i === a ? ctx.moveTo(s[0], s[1]) : ctx.lineTo(s[0], s[1]); } }); };
    ctx.globalAlpha = .45; ctx.strokeStyle = col; ctx.lineWidth = Math.max(3, e.meta.width / m); line(); ctx.stroke(); ctx.globalAlpha = 1;
    ctx.restore();
    drawRowsOf(tr, e.seg, e.meta.rows, m);
    ctx.save(); ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = 1.6; line(); ctx.stroke();
    // quebras
    e.seg.forEach(k => {
      if (!k) return;
      const a = sp(tr[k - 1][0], tr[k - 1][1]), c = sp(tr[k][0], tr[k][1]), md = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], on = e.brk === k;
      ctx.setLineDash([7, 6]); ctx.lineWidth = on ? 4 : 2.5; ctx.strokeStyle = on ? '#ffe066' : '#ff5a4d'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); ctx.setLineDash([]);
      if (Math.hypot(c[0] - a[0], c[1] - a[1]) > 30) { ctx.beginPath(); ctx.arc(md[0], md[1], 10, 0, 7); ctx.fillStyle = on ? '#ffe066' : '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#ff5a4d'; ctx.stroke(); ctx.fillStyle = '#b3382c'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', md[0], md[1] + .5); }
    });
    // pontos: todos quando dá para separar na tela, sempre os começos e fins de trecho
    let lx = -1e9, ly = -1e9;
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(0,0,0,.65)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < tr.length; i++) { const s = sp(tr[i][0], tr[i][1]); if (s[0] < -10 || s[1] < -10 || s[0] > W + 10 || s[1] > H + 10) continue; if (Math.hypot(s[0] - lx, s[1] - ly) < 18) continue; lx = s[0]; ly = s[1]; ctx.beginPath(); ctx.arc(s[0], s[1], 3.2, 0, 7); ctx.fill(); ctx.stroke(); }
    rg.forEach(([a, z]) => [[a, '#2ecc71'], [z, '#ff5a4d']].forEach(([i, c]) => { const s = sp(tr[i][0], tr[i][1]); ctx.beginPath(); ctx.arc(s[0], s[1], 6.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = c; ctx.stroke(); }));
    if (e.sel != null && tr[e.sel]) { const s = sp(tr[e.sel][0], tr[e.sel][1]); ctx.beginPath(); ctx.arc(s[0], s[1], 10, 0, 7); ctx.fillStyle = '#ffe066'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#14201a'; ctx.stroke(); }
    ctx.restore();
  }

  /* =========================================================
     5. LISTA DE SERVIÇOS: menu ⋯, unir, separar, continuar
     ========================================================= */
  css(`.v17h{display:none!important}
#v17u{position:absolute;left:10px;right:82px;top:calc(10px + env(safe-area-inset-top,0px));z-index:9;display:none;align-items:center;gap:10px;background:rgba(16,24,19,.95);color:#fff;border-radius:14px;padding:9px 9px 9px 14px;font-size:14px;line-height:1.3;box-shadow:0 4px 14px #0008}
#v17u.on{display:flex}#v17uT{flex:1}#v17u button{flex:none;border:0;border-radius:10px;padding:9px 13px;font-weight:800;background:#ffe066;color:#14201a}
#v17u .x{background:transparent;color:#fff;padding:9px 6px;font-weight:400;opacity:.7}
.mgl{display:grid;gap:6px;max-height:52vh;overflow:auto;margin:8px 0}
.mgi{display:flex;align-items:center;gap:10px;border:1px solid var(--ln);border-radius:12px;padding:10px;font-size:14px}
.mgi input{width:22px;height:22px;flex:none;margin:0}.mgi .dot{flex:none}.mgi small{display:block;color:var(--mut,#667);margin-top:2px}
.mgi i{font-style:normal;color:#1f7a4d;font-weight:700}`);
  document.getElementById('mapw').insertAdjacentHTML('beforeend', '<div id="v17u"><span id="v17uT"></span><button id="v17uB"></button><button class="x" id="v17uX">✕</button></div>');
  function undoBar(msg, fn, label) {
    $('toast').style.display = 'none'; clearTimeout(toast.h);
    $('v17uT').textContent = msg; $('v17uB').textContent = label || 'Desfazer'; $('v17u').classList.add('on');
    clearTimeout(undoBar.h); undoBar.h = setTimeout(() => $('v17u').classList.remove('on'), 12000);
    $('v17uB').onclick = () => { $('v17u').classList.remove('on'); if (fn) fn(); };
  }
  $('v17uX').onclick = () => $('v17u').classList.remove('on');
  const dd = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const durOf = o => o.dur || Math.max(0, (o.fim || o.date) - o.date);
  const partsOf = o => o.parts && o.parts.length ? o.parts : [{ date: o.date, fim: o.fim || o.date, dur: durOf(o), oper: o.oper || '', impl: o.impl || '' }];
  const hasTrack = o => o && !o.manual && o.track && o.track.length > 1;
  function activeDur(tr) { let d = 0; for (let i = 1; i < tr.length; i++) { const dt = tr[i][2] - tr[i - 1][2]; if (dt > 0 && dt < 120000) d += dt; } return d; }
  function bbOver(a, b, m) { const A = bboxOf(a.track), Bx = bboxOf(b.track), k = m / 111320; return !(A[2] + k < Bx[0] || Bx[2] + k < A[0] || A[3] + k < Bx[1] || Bx[3] + k < A[1]); }
  function restoreOp(o, snapO) { Object.keys(o).forEach(k => delete o[k]); Object.assign(o, snapO); }

  // une os trajetos em ordem de data; devolve a função que desfaz
  function mergeOps(tg, others) {
    const snapT = JSON.parse(JSON.stringify(tg)), pos = others.map(o => [S.ops.indexOf(o), o]).sort((a, b) => a[0] - b[0]);
    const gs = (S.gastos || []).filter(g => others.some(o => o.id === g.oid)).map(g => [g, g.oid]);
    const all = [tg].concat(others).sort((a, b) => a.date - b.date), tr = [], seg = [], parts = [];
    all.forEach(o => { const base = tr.length; normSeg(o.seg, o.track.length).forEach(x => seg.push(base + x)); o.track.forEach(q => tr.push(q.slice())); partsOf(o).forEach(x => parts.push(x)); });
    parts.sort((a, b) => a.date - b.date);
    tg.track = tr; const sg = normSeg(seg, tr.length); if (sg.length > 1) tg.seg = sg; else delete tg.seg;
    tg.date = Math.min(...all.map(o => o.date)); tg.fim = Math.max(...all.map(o => o.fim || o.date));
    tg.dur = all.reduce((a, o) => a + durOf(o), 0); tg.parts = parts;
    tg.oper = [...new Set(all.map(o => (o.oper || '').trim()).filter(Boolean))].join(', ');
    if (!tg.ab) { const w = all.find(o => o.ab); if (w) tg.ab = w.ab; }
    const ids = others.map(o => o.id);
    S.ops = S.ops.filter(o => !ids.includes(o.id)); gs.forEach(([g]) => { g.oid = tg.id; });
    G.opRecalc(tg); save(); render(); draw();
    return () => { restoreOp(tg, snapT); pos.forEach(([i, o]) => S.ops.splice(Math.min(i, S.ops.length), 0, o)); gs.forEach(([g, id]) => { g.oid = id; }); save(); render(); draw(); toast('União desfeita.'); };
  }
  // corta o trajeto nos índices dados; cada pedaço depois do primeiro vira outro serviço
  function splitOp(o, cuts) {
    const snapO = JSON.parse(JSON.stringify(o)), tr = o.track, sg = normSeg(o.seg, tr.length), ps = partsOf(o);
    const cs = [...new Set(cuts)].filter(i => i > 0 && i < tr.length).sort((a, b) => a - b), rg = [];
    let a = 0; cs.concat(tr.length).forEach(b => { if (b - a >= 2) rg.push([a, b]); a = b; });
    if (rg.length < 2) { toast('Cada parte precisa de pelo menos 2 pontos.'); return null; }
    const meta = {}; Object.keys(o).forEach(k => { if (!['id', 'track', 'seg', 'parts', 'pq', 'area', 'areaT', 'dist', 'over', 'edited'].includes(k)) meta[k] = JSON.parse(JSON.stringify(o[k])); });
    const mk = ([a, b], tgt) => {
      const t = tgt || Object.assign({ id: uid() }, JSON.parse(JSON.stringify(meta)));
      t.track = tr.slice(a, b).map(q => q.slice());
      const s2 = normSeg(sg.filter(x => x > a && x < b).map(x => x - a), t.track.length); if (s2.length > 1) t.seg = s2; else delete t.seg;
      const t0 = t.track[0][2], t1 = t.track[t.track.length - 1][2], mine = ps.filter(p => p.date <= t1 + 6e4 && (p.fim || p.date) >= t0 - 6e4);
      t.date = t0; t.fim = t1;
      if (o.parts && mine.length) { t.dur = mine.reduce((x, p) => x + (p.dur || 0), 0); t.oper = [...new Set(mine.map(p => p.oper).filter(Boolean))].join(', ') || t.oper; if (mine.length > 1) t.parts = mine; else delete t.parts; }
      else { t.dur = activeDur(t.track); delete t.parts; }
      G.opRecalc(t); return t;
    };
    const nws = rg.slice(1).map(r => mk(r)); mk(rg[0], o);
    S.ops.splice(S.ops.indexOf(o) + 1, 0, ...nws);
    save(); render(); draw();
    return () => { restoreOp(o, snapO); S.ops = S.ops.filter(x => !nws.includes(x)); save(); render(); draw(); toast('Separação desfeita.'); };
  }
  function splitByDay(o) {
    const ps = partsOf(o); if (ps.length < 2) return;
    const pi = t => { let b = 0, bd = Infinity; ps.forEach((p, k) => { const d = t < p.date ? p.date - t : (t > (p.fim || p.date) ? t - (p.fim || p.date) : 0); if (d < bd) { bd = d; b = k; } }); return b; };
    const cuts = []; let prev = pi(o.track[0][2]);
    for (let i = 1; i < o.track.length; i++) { const k = pi(o.track[i][2]); if (k !== prev) { cuts.push(i); prev = k; } }
    const u = splitOp(o, cuts); if (u) undoBar('Separado em ' + (cuts.length + 1) + ' serviços, um por dia.', u);
  }
  // escolher os serviços para unir
  async function mergeDlg(tg) {
    const near = o => bbOver(tg, o, 40);
    const c = S.ops.filter(o => o !== tg && hasTrack(o)).map(o => ({ o, ty: o.type === tg.type, nr: near(o), dt: Math.abs(o.date - tg.date) }))
      .sort((a, b) => (b.ty - a.ty) || (b.nr - a.nr) || (a.dt - b.dt)).slice(0, 40);
    if (!c.length) return toast('Não há outro serviço gravado para unir.');
    const li = c.map(({ o, nr }) => '<label class="mgi"><input type="checkbox" value="' + o.id + '"><span class="dot" style="background:' + (o.color || COR[o.type] || '#888') + '"></span><span><b>' + esc(NOME[o.type] || o.type) + '</b> · ' + new Date(o.date).toLocaleDateString('pt-BR') + '<small>' + ha(o.area || 0) + ' · ' + esc(o.impl || 'sem implemento') + ' · ' + fmt(o.width || 0, 1) + ' m' + (nr ? ' · <i>mesma área</i>' : '') + '</small></span></label>').join('');
    const ids = await G.vdlg('<form onsubmit="return false"><h2>Unir com outro serviço</h2><p style="margin:0;font-size:14px;color:var(--mut,#667)">Os trajetos viram um só serviço de <b>' + esc(NOME[tg.type] || tg.type) + ' (' + new Date(tg.date).toLocaleDateString('pt-BR') + ')</b>. Onde as passadas se repetem, a área efetiva conta uma vez só. Os gastos passam para ele.</p><div class="mgl">' + li + '</div><p id="mgW" style="margin:0 0 8px;font-size:13px;color:var(--dn)"></p><div class="row"><button type="button" class="btn" data-x>Cancelar</button><button type="button" class="btn pri" data-ok disabled>Unir</button></div></form>', (d, done) => {
      const sel = () => [...d.querySelectorAll('input:checked')].map(x => x.value);
      d.querySelector('.mgl').onchange = () => {
        const v = sel(), ok = d.querySelector('[data-ok]'), os = v.map(id => S.ops.find(o => o.id === id));
        ok.disabled = !v.length; ok.textContent = v.length ? 'Unir ' + (v.length + 1) + ' serviços' : 'Unir';
        const dw = os.some(o => Math.abs((o.width || 0) - tg.width) > .01), dt = os.some(o => o.type !== tg.type);
        d.querySelector('#mgW').textContent = (dw ? 'Há larguras diferentes: a área será calculada com ' + fmt(tg.width, 1) + ' m (dá para trocar em Editar › Dados). ' : '') + (dt ? 'Há serviços de outro tipo: tudo vira ' + (NOME[tg.type] || tg.type) + '.' : '');
      };
      d.querySelector('[data-x]').onclick = () => done(null);
      d.querySelector('[data-ok]').onclick = () => done(sel());
    });
    if (!ids || !ids.length || !S.ops.includes(tg)) return;
    const u = mergeOps(tg, ids.map(id => S.ops.find(o => o.id === id)).filter(Boolean));
    undoBar('Serviços unidos: ' + ha(tg.area) + ' efetivos · ' + ha(tg.areaT) + ' no total.', u);
  }
  // continuar gravando no mesmo serviço (ex.: a gradagem que não terminou ontem)
  function contRec(o) {
    if (T) return toast('Já existe uma gravação em andamento.');
    if (EO) edClose();
    $('opType').value = o.type; $('opType').dispatchEvent(new Event('change'));
    if ($('implSel')) $('implSel').value = [...$('implSel').options].some(x => x.value === o.implId) ? o.implId : '';
    $('impl').value = o.impl || ''; $('wid').value = o.width; $('oper').value = (o.oper || '').split(',')[0].trim();
    if ($('opCol')) $('opCol').value = o.color || COR[o.type] || '#e5c317';
    startTrack('gps'); if (!T) return;
    T.rows = o.rows ? { n: o.rows.n, e: o.rows.e } : null; T.cont = o.id; T.base = { tr: o.track, seg: normSeg(o.seg, o.track.length) };
    if (o.ab) abRestore(o.ab);
    $('hTipo').textContent = '● ' + (NOME[o.type] || o.type) + ' · continuação';
    toast('Continuando ' + (NOME[o.type] || o.type) + ' de ' + dd(o.date) + '. Ao finalizar, entra no mesmo serviço.');
  }
  function similar(no) {
    return S.ops.filter(o => o !== no && hasTrack(o) && o.type === no.type && Math.abs((o.width || 0) - no.width) < .05 && Math.abs(o.date - no.date) < 10 * 864e5 && bbOver(o, no, 40))
      .sort((a, b) => b.date - a.date)[0] || null;
  }
  const _stop = stopTrack;
  stopTrack = function (cancel) {
    const t = T, n0 = S.ops.length;
    _stop(cancel);
    if (!t || cancel || S.ops.length <= n0) return;
    const no = S.ops[S.ops.length - 1];
    if (t.ab) { no.ab = { c: t.ab.c, edge: t.ab.edge, name: t.ab.name }; save(); }
    try {
      const tg = t.cont && S.ops.find(x => x.id === t.cont);
      if (tg) { const u = mergeOps(tg, [no]); undoBar('Adicionado a ' + (NOME[tg.type] || tg.type) + ' de ' + dd(tg.date) + ': ' + ha(tg.area) + ' efetivos no total.', u); return; }
      const c = similar(no);
      if (c) undoBar('Parece continuação de ' + (NOME[c.type] || c.type) + ' de ' + dd(c.date) + '. Unir os dois?', () => { const u = mergeOps(c, [no]); undoBar('Serviços unidos: ' + ha(c.area) + ' efetivos.', u); }, 'Unir');
    } catch (e) { console.error(e); }
  };

  async function opMenu(o, li) {
    const h = li.querySelector('[data-h]'), fx = li.querySelector('[data-ofix]'), ps = partsOf(o);
    const op = [];
    if (hasTrack(o)) {
      op.push(['cont', '▶ Continuar gravando neste serviço'], ['merge', '⧉ Unir com outro serviço…']);
      if (ps.length > 1) op.push(['days', '✂ Separar por dia (' + ps.length + ' dias)']);
      op.push(['fl', '⬚ Ver falhas no piquete']);
      op.push(['col', '🎨 Cor do trajeto']);
    }
    if (fx) op.push(['fix', '⚠ Corrigir saltos de GPS']);
    if (h) op.push(['h', (o.hide ? '👁 Mostrar' : '🙈 Ocultar') + ' no mapa']);
    op.push(['del', '🗑 Excluir serviço']);
    const c = await pickArea((NOME[o.type] || o.type) + ' · ' + new Date(o.date).toLocaleDateString('pt-BR'), op);
    if (!c) return;
    if (c === 'cont') contRec(o);
    if (c === 'merge') mergeDlg(o);
    if (c === 'days') splitByDay(o);
    if (c === 'fl') flOpen(o);
    const map = { col: '[data-ocol]', fix: '[data-ofix]', h: '[data-h]', del: '[data-do]' };
    if (map[c]) { const b = li.querySelector(map[c]); if (b) b.click(); }
  }
  function opBtns() {
    document.querySelectorAll('#lO .li').forEach(li => {
      const x = li.querySelector('[data-do]'); if (!x || li.dataset.v17) return;
      const o = S.ops.find(q => q.id === x.dataset.do); if (!o) return;
      li.dataset.v17 = 1;
      li.querySelectorAll('[data-ocol],[data-h],[data-ofix],[data-do]').forEach(b => b.classList.add('v17h'));
      const g = li.querySelector('[data-og]');
      if (hasTrack(o)) g.insertAdjacentHTML('beforebegin', '<button class="btn s" data-oed="' + o.id + '">✎ Editar</button>');
      g.insertAdjacentHTML('afterend', '<button class="btn s" data-omore="' + o.id + '" title="Mais opções">⋯ Mais</button>');
      if (o.rows) { const sm = li.querySelector('.t small:nth-of-type(2)'); if (sm) sm.insertAdjacentHTML('beforeend', ' · ' + o.rows.n + ' linhas × ' + fmt(o.rows.e * 100, 0) + ' cm'); }
      const ps = partsOf(o);
      if (ps.length > 1) li.querySelector('.t').insertAdjacentHTML('beforeend', '<small>' + ps.length + ' dias: ' + ps.map(p => dd(p.date) + (p.oper ? ' (' + esc(p.oper) + ')' : '')).join(' · ') + '</small>');
    });
  }
  document.body.addEventListener('click', e => {
    const b = e.target.closest('[data-oed],[data-omore]'); if (!b) return;
    const o = S.ops.find(x => x.id === (b.dataset.oed || b.dataset.omore)); if (!o) return;
    if (b.dataset.oed) edOpen(o); else opMenu(o, b.closest('.li'));
  });
  // botão Editar também no replay
  $('rpX').insertAdjacentHTML('beforebegin', '<button id="rpEd" title="Editar este serviço">✎</button>');
  let RPO = null;
  document.body.addEventListener('click', e => { const b = e.target.closest('[data-oplay]'); if (b) RPO = S.ops.find(x => x.id === b.dataset.oplay) || null; }, true);
  $('rpEd').onclick = () => { const o = RPO; if (o) edOpen(o); };

  // aviso no topo e o ✕ do aviso
  const _chip = window.G15chip;
  window.G15chip = t => EO ? '✎ Editando serviço · ' + (NOME[EO.meta.type] || EO.meta.type) : (_chip ? _chip(t) : null);
  const _mcx = $('mcX').onclick;
  $('mcX').onclick = ev => { if (EO) { if (!EO.dirty || confirm('Descartar as alterações deste serviço?')) edClose(); return; } if (_mcx) _mcx(ev); };

  window.G17rpRows = (o, m, i) => {
    if (!o.rows || i < 1) return;
    try { drawRowsOf(o.track.slice(0, i + 1), (o.seg || [0]).filter(x => x <= i), o.rows, m); } catch (e) { console.error(e); }
  };

  /* =========================================================
     6. FALHAS: o que ficou sem passar dentro do piquete
     ========================================================= */
  css(`#flbar{position:absolute;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:7;display:none;background:rgba(16,24,19,.94);color:#fff;border-radius:14px;padding:10px 12px;box-shadow:0 2px 10px #0008;font-size:13px;line-height:1.35}
#flbar.on{display:block}#flbar b{font-weight:800}#flbar .fr{display:flex;gap:8px;margin-top:8px}
#flbar button{border:0;border-radius:10px;padding:9px 12px;font-weight:700;background:#ffffff26;color:#fff;font-size:13px}#flbar button.pri{background:#ffe066;color:#14201a;margin-left:auto}
body.v19fl #coord,body.v19fl #live{visibility:hidden!important}`);
  document.getElementById('mapw').insertAdjacentHTML('beforeend', '<div id="flbar"><div id="flT"></div><div class="fr"><button id="flM"></button><button id="flE">✎ Corrigir no trajeto</button><button class="pri" id="flX">Fechar</button></div></div>');
  let FL = null;
  // desenha o piquete, apaga o que o trator cobriu e a faixa da borda; o que sobra é falha
  function falhas(o, pq, margin) {
    const P = proj(pq.c[0]), poly = pq.c.map(P.f);
    let b = [1e9, 1e9, -1e9, -1e9]; poly.forEach(q => { b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])]; });
    const sc = Math.min(2, 1600 / Math.max(b[2] - b[0], b[3] - b[1], 1)), cv = document.createElement('canvas');
    cv.width = Math.ceil((b[2] - b[0]) * sc) + 2; cv.height = Math.ceil((b[3] - b[1]) * sc) + 2;
    const x = cv.getContext('2d', { willReadFrequently: true }), X = q => (q[0] - b[0]) * sc + 1, Y = q => (b[3] - q[1]) * sc + 1;
    x.fillStyle = '#ff3b30'; x.beginPath(); poly.forEach((q, i) => i ? x.lineTo(X(q), Y(q)) : x.moveTo(X(q), Y(q))); x.closePath(); x.fill();
    x.globalCompositeOperation = 'destination-out'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = Math.max(1, o.width * sc);
    G.segRanges(o.track.length, o.seg).forEach(([a, z]) => { x.beginPath(); for (let i = a; i <= z; i++) { const q = P.f(o.track[i]); i === a ? x.moveTo(X(q), Y(q)) : x.lineTo(X(q), Y(q)); } if (a === z) { const q = P.f(o.track[a]); x.lineTo(X(q) + .01, Y(q)); } x.stroke(); });
    if (margin > 0) { x.lineWidth = margin * 2 * sc; x.beginPath(); poly.forEach((q, i) => i ? x.lineTo(X(q), Y(q)) : x.moveTo(X(q), Y(q))); x.closePath(); x.stroke(); }
    const d = x.getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) n++;
    // listras vermelhas e brancas: aparecem sobre qualquer cor de trajeto
    const pc = document.createElement('canvas'); pc.width = pc.height = 12; const px = pc.getContext('2d');
    px.fillStyle = '#ff2d20'; px.fillRect(0, 0, 12, 12); px.strokeStyle = '#fff'; px.lineWidth = 3.5; px.beginPath(); px.moveTo(-3, 15); px.lineTo(15, -3); px.moveTo(-3, 3); px.lineTo(3, -3); px.moveTo(9, 15); px.lineTo(15, 9); px.stroke();
    x.globalCompositeOperation = 'source-in'; x.fillStyle = x.createPattern(pc, 'repeat'); x.fillRect(0, 0, cv.width, cv.height);
    const area = n / sc / sc, tot = pArea(pq.c);
    return { pq, cv, area, pct: tot > 0 ? area / tot * 100 : 0, tl: P.i([b[0] - 1 / sc, b[3] + 1 / sc]), br: P.i([b[2] + 1 / sc, b[1] - 1 / sc]) };
  }
  const MARG = [0, 1, 1.5, 3, 5];
  function flCalc() {
    const o = FL.o, mg = S.flMargin != null ? S.flMargin : 1.5;
    FL.r = (o.pq || []).map(x => S.paddocks.find(q => q.id === x.id)).filter(Boolean).map(q => falhas(o, q, mg));
    const tot = FL.r.reduce((a, r) => a + r.area, 0);
    $('flT').innerHTML = '<b>Falhas de ' + esc(NOME[o.type] || o.type) + ' (' + new Date(o.date).toLocaleDateString('pt-BR') + '): ' + ha(tot) + '</b><br>' +
      FL.r.map(r => esc(r.pq.name || 'Piquete') + ': ' + ha(r.area) + ' (' + fmt(r.pct, 1) + '% do piquete)').join(' · ') +
      '<br><small style="opacity:.75">Listrado em vermelho no mapa. A faixa junto da cerca (Borda) não conta como falha.</small>';
    $('flM').textContent = 'Borda: ' + fmt(mg, mg % 1 ? 1 : 0) + ' m';
    draw();
  }
  function flOpen(o) {
    if (T) return toast('Finalize a gravação antes.');
    if (EO) edClose();
    if (!o.pq || !o.pq.length) { o.pq = paddocksOf(o); }
    if (!o.pq.length) return toast('Este serviço não passou dentro de nenhum piquete.');
    FL = { o }; sheet && window._sh !== 0 && (FL.sh = 1, sheet(0));
    document.body.classList.add('v19fl'); $('flbar').classList.add('on');
    fitPts([].concat(...o.pq.map(x => (S.paddocks.find(q => q.id === x.id) || { c: [] }).c)));
    flCalc();
  }
  function flClose() { if (!FL) return; if (FL.sh) sheet(1); FL = null; document.body.classList.remove('v19fl'); $('flbar').classList.remove('on'); draw(); }
  $('flX').onclick = flClose;
  $('flE').onclick = () => { const o = FL && FL.o; flClose(); if (o) { edOpen(o); toast('Use ＋ Trecho para desenhar a passada que faltou.'); } };
  $('flM').onclick = () => { const mg = S.flMargin != null ? S.flMargin : 1.5; S.flMargin = MARG[(MARG.indexOf(mg) + 1) % MARG.length]; save(); flCalc(); };
  function drawFalhas() {
    if (!FL || !FL.r || window.PRN) return;
    ctx.save(); ctx.globalAlpha = .85;
    FL.r.forEach(r => { const a = sp(r.tl[0], r.tl[1]), z = sp(r.br[0], r.br[1]); ctx.drawImage(r.cv, a[0], a[1], z[0] - a[0], z[1] - a[1]); });
    ctx.restore();
  }
  window.G19 = { flOpen };

  /* ---------- liga tudo ---------- */
  const _d14 = window.drawOpsV14;
  window.drawOpsV14 = function (m) {
    _d14(m);
    try {
      if (S.lay.o !== false) S.ops.forEach(o => { if (o.rows && !o.hide && S.filt[o.type] !== false && o.track && o.track.length > 1 && o !== window.EDO && !(document.getElementById('rpl').classList.contains('on') && o === RPO)) drawRowsOf(o.track, o.seg, o.rows, m); });
      if (T && T.rows && T.pts.length > 1) drawRowsOf(T.pts, T.seg, T.rows, m);
      drawFalhas(); drawGuide(m); drawEdit(m);
      if (T) guideHud();
    } catch (e) { console.error(e); }
  };
  const _r17 = render;
  render = function () { _r17(); try { opBtns(); rowsVis(); } catch (e) { console.error(e); } };
  render();
})();
