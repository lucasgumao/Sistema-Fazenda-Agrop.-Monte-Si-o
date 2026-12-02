/* =====================================================================
   Gleba v15
   - mapa mais nítido: blocos alinhados aos pixels da tela, nitidez ajustável
     (Econômica / Equilibrada / Máxima), centro da tela carrega primeiro
   - zoom só no mapa: o resto do app não amplia mais (nem ao tocar num campo)
   - modo série: linhas de aspersores, linhas e marcadores sem perguntar de novo,
     com nome numerado e "Desfazer"
   - aspersores direto numa tubulação existente (toque nela e pronto)
   - ímã ao demarcar (cantos, linhas e marcadores), também andando com GPS
     e ao arrastar cantos; "Seguir" acompanha o traçado da linha onde grudou
   - marcadores no mesmo ponto aparecem em leque, ligados ao ponto real
   - ocultar nomes: por item, por grupo ou todos (marcadores / linhas)
   - grupos de itens (pastas) com mostrar/ocultar, ver no mapa e excluir
   - subseções de "Itens do mapa" recolhíveis
   - versão limpa: só as demarcações (botão na barra lateral ou tecla H)
   Roda depois do gleba-v14.js e usa o que ele exporta em window.G14.
   ===================================================================== */
(function () {
  if (typeof S === 'undefined' || !window.G14) return;
  const X14 = window.G14;
  const css = t => document.head.insertAdjacentHTML('beforeend', '<style>' + t + '</style>');
  const qa = (s, r) => [...(r || document).querySelectorAll(s)];
  const n2 = v => parseFloat(String(v == null ? '' : v).replace(',', '.'));
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  };
  // ids únicos mesmo criando centenas no mesmo milissegundo
  const uid2 = (() => { let c = 0; return () => uid() + (c++ % 1296).toString(36); })();
  const segD = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(a[0] + t * dx - x, a[1] + t * dy - y); };
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const _ns = ns;
  ns = function () { _ns(); S.groups = S.groups || []; };
  ns();

  let RAP = null;           // modo série: { k: 'a' | 'l' | 'm', n, ... }
  let LSN = null, FB = [];  // último ponto que grudou; lotes do "Seguir" (para desfazer de uma vez)
  let FLASH = null, HSN = null, FLASHL = null;

  /* =========================================================
     0. AVISO COM "DESFAZER"
     ========================================================= */
  document.body.insertAdjacentHTML('beforeend', '<div id="utoast"><span></span><button type="button">Desfazer</button></div>');
  let utT = 0, utFn = null;
  function toastU(msg, fn) {
    const el = $('utoast'); el.firstChild.textContent = msg; utFn = fn || null;
    el.lastChild.style.display = fn ? '' : 'none'; el.classList.add('on');
    clearTimeout(utT); utT = setTimeout(() => { el.classList.remove('on'); utFn = null; }, 6000);
  }
  $('utoast').lastChild.onclick = () => { const f = utFn; utFn = null; $('utoast').classList.remove('on'); if (f) f(); };

  /* =========================================================
     1. ZOOM SÓ NO MAPA
     O iPhone ignora user-scalable=no e amplia a página ao tocar em campos
     com letra menor que 16 px. Aqui: nada amplia, só o mapa (que tem gesto próprio).
     ========================================================= */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, e => e.preventDefault(), { passive: false }));
  document.addEventListener('touchmove', e => { if (e.touches && e.touches.length > 1 && !(e.target.closest && e.target.closest('#map'))) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', e => { if (!(e.target.closest && e.target.closest('#map'))) e.preventDefault(); }, { passive: false });
  const vpm = document.querySelector('meta[name=viewport]'), vpc = vpm && vpm.content;
  function unzoom() {
    if (!vpm || !window.visualViewport || visualViewport.scale <= 1.01) return;
    vpm.content = vpc + ',minimum-scale=1'; setTimeout(() => { vpm.content = vpc; }, 300);
  }
  if (window.visualViewport) visualViewport.addEventListener('resize', () => {
    const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    clearTimeout(unzoom.t); unzoom.t = setTimeout(unzoom, 250);
  });
  document.addEventListener('focusout', () => setTimeout(unzoom, 350));

  /* =========================================================
     2. MAPA MAIS NÍTIDO
     ========================================================= */
  const mq = () => S.mq != null ? S.mq : (S.hd === false ? 0 : 2);
  // quantos níveis de zoom acima buscar para a tela: Máxima usa a densidade real (iPhone = 3x)
  HDz = function () { const q = mq(); if (q === 0 || dpr < 1.2) return 0; if (q === 1) return dpr >= 1.5 ? 1 : 0; return Math.log2(dpr); };
  const pxR = v => Math.round(v * dpr) / dpr;
  // blocos alinhados aos pixels físicos: sem borrão de reamostragem e sem frestas entre blocos
  drawT = function (t, zi, tx, ty, im, dx, dy, sz) {
    const s = sz - .6, x0 = pxR(dx), y0 = pxR(dy), w = pxR(dx + s) - x0, h = pxR(dy + s) - y0;
    if (im.ok && !im.ph) { ctx.drawImage(im, x0, y0, w, h); return; }
    const n = 2 ** zi, wx = ((tx % n) + n) % n;
    // ao afastar: os 4 blocos mais detalhados já carregados ficam no lugar do pai borrado
    if (zi < 23) {
      const ch = [];
      for (let j = 0; j < 4; j++) { const c = cache.get(t.replace('{z}', zi + 1).replace('{x}', wx * 2 + (j & 1)).replace('{y}', ty * 2 + (j >> 1))); if (!c || !c.ok || c.ph) { ch.length = 0; break; } ch.push(c); }
      if (ch.length === 4) { const xm = pxR(dx + s / 2), ym = pxR(dy + s / 2); ch.forEach((c, j) => { const ax = j & 1 ? xm : x0, ay = j >> 1 ? ym : y0; ctx.drawImage(c, ax, ay, (j & 1 ? x0 + w : xm) - ax, (j >> 1 ? y0 + h : ym) - ay); }); return; }
    }
    for (let a = 1; a <= 6 && zi - a >= 0; a++) {
      const g = tile(t.replace('{z}', zi - a).replace('{x}', wx >> a).replace('{y}', ty >> a));
      if (g.ok && !g.ph) { const ws = 256 / 2 ** a; ctx.drawImage(g, (wx - ((wx >> a) << a)) * ws, (ty - ((ty >> a) << a)) * ws, ws, ws, x0, y0, w, h); return; }
    }
  };
  // pede primeiro os blocos do centro da tela (o que você está olhando aparece antes)
  function warm() {
    const zi = Math.min(tz(), Math.max(1, Math.ceil(V.z - .25 + HDz()))), k = 2 ** (V.z - zi), c = wp(V.lng, V.lat, zi), n = 2 ** zi, L = [];
    const x0 = Math.floor((c[0] - W / 2 / k) / 256), x1 = Math.floor((c[0] + W / 2 / k) / 256), y0 = Math.floor((c[1] - H / 2 / k) / 256), y1 = Math.floor((c[1] + H / 2 / k) / 256);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) > 400) return;
    for (let ty = y0; ty <= y1; ty++) { if (ty < 0 || ty >= n) continue; for (let tx = x0; tx <= x1; tx++) L.push([tx, ty, (tx + .5 - c[0] / 256) ** 2 + (ty + .5 - c[1] / 256) ** 2]); }
    L.sort((a, b) => a[2] - b[2]);
    (TL[bm] || []).forEach(t => L.forEach(q => { const u = t.replace('{z}', zi).replace('{x}', ((q[0] % n) + n) % n).replace('{y}', q[1]); if (!cache.has(u)) tile(u); }));
  }
  // nitidez também no painel Satélite (o antigo "Nitidez máxima" vira 3 opções)
  {
    const hd = $('hd'), row = hd && hd.closest('.row');
    if (row) {
      row.style.display = 'none';
      row.insertAdjacentHTML('afterend', '<div class="row"><div><label>Nitidez da imagem</label><select id="mqSel"><option value="2">Máxima: usa toda a resolução da tela (mais dados)</option><option value="1">Equilibrada</option><option value="0">Econômica: menos dados móveis</option></select></div></div>');
      $('mqSel').onchange = () => { S.mq = +$('mqSel').value; save(); draw(); };
    }
  }

  /* =========================================================
     3. NOMES NO MAPA: por item, por grupo ou todos
     ========================================================= */
  const grpOf = o => o && o.gid && S.groups.find(g => g.id === o.gid);
  window.cleanOn = () => !!S.clean;
  window.lblOff = (o, k) => {
    if (S.clean || o.hName) return true;
    const g = grpOf(o); if (g && g.hn) return true;
    if (k === 'l' && S.lNames === false) return true;
    if (k === 'm' && S.mNames === false) return true;
    return false;
  };

  /* =========================================================
     4. MARCADORES NO MESMO PONTO: leque ligado ao ponto real
     ========================================================= */
  let CL = new Map();
  const PPOS = new Map();
  window.ptScr = p => { const q = PPOS.get(p.id); return q ? [q[0], q[1]] : sp(p.lng, p.lat); };
  const ptOn = p => !(p.hide || !lOn(p) || S.lay.m === false || S.fm[p.type] === false);
  // versão limpa: marcador vira pontinho (ou some); de longe continua sumindo como antes
  window.ptVis2 = p => { const v = X14.ptVis(p); if (!S.clean || !v) return v; return S.cleanM === 'off' ? null : { dot: 1, clean: 1 }; };
  // juntos = a menos de 1,5 m do primeiro do grupo (não encadeia linhas de aspersores)
  function clusters(pts) {
    const cell = 1.6e-5, M = new Map(), out = [], seen = new Set(), key = (x, y) => x + ':' + y;
    pts.forEach(p => { const k = key(Math.floor(p.lng / cell), Math.floor(p.lat / cell)); let a = M.get(k); if (!a) M.set(k, a = []); a.push(p); });
    pts.forEach(p => {
      if (seen.has(p)) return; seen.add(p); const g = [p], ax = Math.floor(p.lng / cell), ay = Math.floor(p.lat / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) (M.get(key(ax + dx, ay + dy)) || []).forEach(b => { if (!seen.has(b) && dist([p.lng, p.lat], [b.lng, b.lat]) < 1.5) { seen.add(b); g.push(b); } });
      out.push(g);
    });
    return out;
  }
  function badge(x, y, n) {
    const t = String(n); ctx.font = '700 11px system-ui'; const w = Math.max(18, ctx.measureText(t).width + 9);
    ctx.beginPath(); ctx.arc(x, y, 9, Math.PI / 2, Math.PI * 1.5); ctx.arc(x + w - 18, y, 9, -Math.PI / 2, Math.PI / 2); ctx.closePath();
    ctx.fillStyle = '#263238'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(t, x + (w - 18) / 2, y + 4);
  }
  function drawOne(q, s, labs, m) {
    const p = q.p, v = q.v, mk = X14.mkOf(p.type);
    if (p.r && V.z >= 16 && !S.clean) { ctx.beginPath(); ctx.arc(q.s[0], q.s[1], p.r / m, 0, 7); ctx.fillStyle = 'rgba(0,166,166,.15)'; ctx.fill(); ctx.strokeStyle = 'rgba(0,166,166,.6)'; ctx.lineWidth = 1; ctx.stroke(); }
    PPOS.set(p.id, s);
    if (v.dot) { ctx.beginPath(); ctx.arc(s[0], s[1], v.clean ? (p.type === 'aspersor' ? 2.5 : 3.5) : p.type === 'aspersor' ? 3.5 : 5, 0, 7); ctx.fillStyle = mk[0]; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); return; }
    const im = X14.svgImg('pin:' + p.type, glyphSvg(mk[1], mk[0], 'pin'));
    if (im.ok) ctx.drawImage(im, s[0] - v.w / 2, s[1] - v.h, v.w, v.h);
    if (v.label && !lblOff(p, 'm')) labs.push({ p, s, pri: MK_PRI[p.type] || 3 });
  }
  window.drawPtsV14 = function (m) {
    ctx.save(); ctx.textAlign = 'center'; PPOS.clear(); CL = new Map(); const labs = [], vis = [];
    sortL(S.points).forEach(p => {
      if (!ptOn(p)) return; const s = sp(p.lng, p.lat);
      if (s[0] < -120 || s[1] < -120 || s[0] > W + 120 || s[1] > H + 160) return;
      const v = ptVis2(p); if (v) vis.push({ p, s, v });
    });
    const by = new Map(vis.map(q => [q.p, q]));
    clusters(vis.map(q => q.p)).forEach(g => {
      const it = g.map(p => by.get(p));
      if (it.length === 1 || S.clean) { it.forEach(q => drawOne(q, q.s, labs, m)); return; }
      it.sort((a, b) => (MK_PRI[a.p.type] || 3) - (MK_PRI[b.p.type] || 3) || String(a.p.name).localeCompare(String(b.p.name)));
      const c = it[0].s, n = it.length, full = it.some(q => !q.v.dot), info = { n, ids: it.map(q => q.p), dot: !full };
      it.forEach(q => CL.set(q.p.id, info));
      if (!full) { // de longe: uma bolinha com a quantidade
        drawOne(it[0], c, labs, m); it.forEach(q => PPOS.set(q.p.id, c)); badge(c[0] + 5, c[1] - 9, n); return;
      }
      // perto: leque em arco acima do ponto (até 4) ou em volta (5 ou mais)
      const arc = n <= 4, R = arc ? 46 : Math.min(90, Math.max(48, 21 / Math.sin(Math.PI / n))), span = arc ? 56 * (n - 1) : 360, a0 = arc ? -90 - span / 2 : -90;
      const pos = it.map((q, i) => { const a = (arc ? a0 + span * i / (n - 1) : a0 + 360 * i / n) * Math.PI / 180; return [c[0] + R * Math.cos(a), c[1] + R * Math.sin(a)]; });
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
      pos.forEach(s => { ctx.beginPath(); ctx.moveTo(c[0], c[1]); ctx.lineTo(s[0], s[1]); ctx.stroke(); });
      ctx.shadowBlur = 0;
      it.forEach((q, i) => drawOne(q, pos[i], labs, m));
      ctx.beginPath(); ctx.arc(c[0], c[1], 6, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#263238'; ctx.stroke();
      badge(c[0] + 8, c[1] + 12, n);
    });
    // nomes: os mais importantes primeiro; se encostaria em outro, não aparece
    ctx.font = '600 12px system-ui'; ctx.shadowColor = '#000'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; const box = [];
    labs.sort((a, b) => a.pri - b.pri).forEach(L => {
      const w = ctx.measureText(L.p.name).width + 8, h = L.p.obs && L.p.sObs ? 34 : 18, bx = [L.s[0] - w / 2, L.s[1] + 2, L.s[0] + w / 2, L.s[1] + 2 + h];
      if (box.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) return; box.push(bx);
      ctx.shadowBlur = 4; ctx.fillText(L.p.name, L.s[0], L.s[1] + 14); if (L.p.obs && L.p.sObs) ctx.fillText(L.p.obs, L.s[0], L.s[1] + 29); ctx.shadowBlur = 0;
    });
    ctx.restore();
  };
  function stackPick(c) {
    const d = $('isheet'), p0 = c.ids[0];
    d.innerHTML = '<div class="ih"><span class="ico" style="width:44px;height:44px">' + glyphSvg('outro', '#455a64', 'badge') + '</span><div><b>' + c.n + ' marcadores no mesmo ponto</b><small class="mono">' + esc(fmtCoord([p0.lng, p0.lat])) + '</small></div><button type="button" class="x">✕</button></div>' +
      c.ids.map((p, i) => '<button type="button" class="il" data-sk="' + i + '">' + X14.icoHtml(p.type, 28) + '<span><b>' + esc(p.name) + '</b><small>' + esc(X14.mkOf(p.type)[2]) + '</small></span><i>›</i></button>').join('') +
      '<div class="iacts"><button type="button" data-sk="z"><span>🔍</span>Aproximar</button><button type="button" data-sk="add"><span>＋</span>Outro aqui</button></div>';
    d.onclick = e => {
      if (e.target === d) return d.close(); const b = e.target.closest('button'); if (!b) return; d.close(); const v = b.dataset.sk;
      if (v === 'z') { V.lng = p0.lng; V.lat = p0.lat; V.z = Math.min(maxZ(), Math.max(V.z + 2, 17.8)); draw(); }
      else if (v === 'add') X14.newMarkerAt([p0.lng, p0.lat]);
      else if (v != null) setTimeout(() => X14.openInfo('m', c.ids[+v]), 50);
    };
    d.showModal();
  }

  /* =========================================================
     5. ÍMÃ: gruda em marcadores, cantos e linhas
     ========================================================= */
  const snapOn = () => S.snap !== false;
  const lineKind = () => ['l', 'a', 'rl'].includes(drawKind);
  const folOn = () => lineKind() ? S.folL !== false : S.folA === true;
  // resultado no formato da régua ({ g, sh, e, t }) para poder seguir o traçado
  function snapFind(x, y, excl) {
    let b = null, bd = 1e9;
    if (S.lay.m !== false) S.points.forEach(p => {
      if (p === excl || !ptOn(p)) return; const s = sp(p.lng, p.lat), d = Math.hypot(s[0] - x, s[1] - y);
      if (d < 18 && d - 8 < bd) { bd = d - 8; b = { g: [p.lng, p.lat], k: 'm', o: p }; }
    });
    shapesAll().forEach(sh => {
      if (sh.o === excl) return; const c = sh.c, n = c.length, E = sh.cl ? n : n - 1; if (n < 2) return;
      for (let i = 0; i < n; i++) {
        const s = sp(c[i][0], c[i][1]), d = Math.hypot(s[0] - x, s[1] - y);
        if (d < 16 && d - 4 < bd) { bd = d - 4; const last = !sh.cl && i === n - 1; b = { g: c[i].slice(), k: 'v', sh, e: last ? i - 1 : i, t: last ? 1 : 0 }; }
      }
      for (let i = 0; i < E; i++) {
        const a = sp(c[i][0], c[i][1]), q = sp(c[(i + 1) % n][0], c[(i + 1) % n][1]), dx = q[0] - a[0], dy = q[1] - a[1];
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))), px = a[0] + t * dx, py = a[1] + t * dy, d = Math.hypot(px - x, py - y);
        if (d < 13 && d < bd) { bd = d; const A = c[i], B = c[(i + 1) % n]; b = { g: [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t], k: 'e', sh, e: i, t }; }
      }
    });
    return b;
  }
  // em metros (demarcar andando): canto até 3 m, linha até 2 m
  function snapM(g) {
    const f = LOC(g[0], g[1]); let best = null, bd = 1e9;
    shapesAll().forEach(sh => {
      const c = sh.c, n = c.length, E = sh.cl ? n : n - 1; if (n < 2) return; const m = c.map(q => f(q[0], q[1]));
      if (Math.min(...m.map(q => Math.abs(q[0]))) > 400 && Math.min(...m.map(q => Math.abs(q[1]))) > 400) return;
      for (let i = 0; i < n; i++) { const d = Math.hypot(m[i][0], m[i][1]); if (d < 3 && d - 1 < bd) { bd = d - 1; best = c[i].slice(); } }
      for (let i = 0; i < E; i++) {
        const a = m[i], b = m[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(a[0] + t * dx, a[1] + t * dy);
        if (d < 2 && d < bd) { bd = d; const A = c[i], B = c[(i + 1) % n]; best = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]; }
      }
    });
    return best;
  }
  // andando com GPS: o ponto novo gruda na cerca/linha vizinha (roda depois de quem adicionou o ponto)
  let wkN = 0;
  GPS.subs.push(() => Promise.resolve().then(() => {
    if (!WK || mode !== 'poly') { wkN = 0; return; }
    if (draft.length > wkN && snapOn()) { const i = draft.length - 1, s = snapM(draft[i]); if (s) draft[i] = s; }
    wkN = draft.length;
  }));
  // arrastar um canto ou um marcador: ao soltar, gruda
  cv.addEventListener('pointerup', () => {
    if (!snapOn() || !G || !G.mv || G.stop) return;
    if (mode === 'edit' && G.h != null && edit && edit.c[G.h]) {
      const q = edit.c[G.h], s0 = sp(q[0], q[1]), s = snapFind(s0[0], s0[1], edit.p);
      if (s) { edit.c[G.h] = s.g.slice(); FLASH = { g: s.g.slice(), t: Date.now() }; draw(); setTimeout(draw, 750); }
    } else if (mode === 'mvpt' && G.hp) {
      const s0 = sp(G.hp.lng, G.hp.lat), s = snapFind(s0[0], s0[1], G.hp);
      if (s) { G.hp.lng = s.g[0]; G.hp.lat = s.g[1]; FLASH = { g: s.g.slice(), t: Date.now() }; save(); draw(); setTimeout(draw, 750); }
    }
  });
  // no computador: mostra onde vai grudar antes de clicar
  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || !(mode === 'poly' || mode === 'point') || !snapOn() || P.size || shp) { if (HSN) { HSN = null; draw(); } return; }
    HSN = (RAP && RAP.how === 'tub') ? null : snapFind(e.offsetX, e.offsetY);
    if (HSN && mode === 'poly' && draft.length) HV = HSN.g;
    draw();
  });

  /* =========================================================
     6. TOQUES NO MAPA
     ========================================================= */
  const _tap = tap;
  tap = async function (x, y) {
    const rpOn = $('rpl') && $('rpl').classList.contains('on');
    // aspersores em série, modo tubulação inteira
    if (mode === 'poly' && RAP && RAP.k === 'a' && RAP.how === 'tub') { const l = lineAt(x, y); if (l) return aspFromLine(l); return toast('Toque em cima de uma tubulação (linha azul).'); }
    if (mode === 'point' && RAP && RAP.k === 'm') return serMarker(x, y);
    // marcador novo: com ímã, em cima de outro usa a mesma coordenada (fica empilhado)
    if (mode === 'point' && snapOn()) { const s = snapFind(x, y); if (s) { mode = null; drawBar(); FLASH = { g: s.g.slice(), t: Date.now() }; return X14.newMarkerAt(s.g.slice()); } }
    if (mode === 'mvpt' && snapOn() && edit && edit.pt) { const s = snapFind(x, y, edit.pt); if (s) { edit.pt.lng = s.g[0]; edit.pt.lat = s.g[1]; FLASH = { g: s.g.slice(), t: Date.now() }; save(); draw(); return; } }
    // vários marcadores no mesmo ponto, vistos de longe: escolher qual
    if (!mode && !T && !rpOn) { const h = X14.hitAt(x, y); if (h && h.k === 'm') { const c = CL.get(h.o.id); if (c && c.n > 1 && c.dot) { $('tip').style.display = 'none'; return stackPick(c); } } }
    // desenhando com ímã
    if (mode === 'poly' && !shp && snapOn()) {
      const s = snapFind(x, y);
      if (s) {
        const n0 = draft.length, q = sp(s.g[0], s.g[1]);
        await _tap(q[0], q[1]);
        if (mode === 'poly' && draft.length === n0 + 1) {
          draft[n0] = s.g.slice();
          // dois pontos na mesma linha/contorno: o traço acompanha o desenho dela
          if (folOn() && s.sh && LSN && LSN.i === n0 - 1 && LSN.s.sh && LSN.s.sh.o === s.sh.o) {
            try { const f = follow(LSN.s, s), mid = f.p.slice(1, -1); if (mid.length && mid.length < 3000) { draft.splice(n0, 0, ...mid.map(c => c.slice())); FB.push({ b: n0, a: draft.length }); } } catch (e) { }
          }
          LSN = { i: draft.length - 1, s }; FLASH = { g: s.g.slice(), t: Date.now() }; drawBar(); setTimeout(draw, 750);
        } else LSN = null;
        return;
      }
      LSN = null;
    }
    return _tap(x, y);
  };
  function lineAt(x, y) {
    let b = null, bd = 22; if (S.lay.l === false) return null;
    S.lines.forEach(l => { if (!lOn(l)) return; const c = l.c; for (let i = 1; i < c.length; i++) { const d = segD(x, y, sp(c[i - 1][0], c[i - 1][1]), sp(c[i][0], c[i][1])); if (d < bd) { bd = d; b = l; } } });
    return b;
  }
  // desfazer: um lote do "Seguir" sai de uma vez
  const _undo = $('bUndo').onclick;
  $('bUndo').onclick = function () {
    if (mode === 'poly' && FB.length) { const f = FB[FB.length - 1]; if (f.a === draft.length) { FB.pop(); draft.length = f.b; LSN = null; drawBar(); return; } FB.length = 0; }
    LSN = null; return _undo.apply(this, arguments);
  };

  /* =========================================================
     7. BARRA DO DESENHO: ímã, seguir, tubulação inteira
     ========================================================= */
  // barra compacta: uma linha só, ações secundárias como ícones com legenda curta
  $('fUndo').insertAdjacentHTML('beforebegin', '<button class="btn ic" id="fSnap" title="Ímã: gruda em cantos, linhas e marcadores">🧲<small>Ímã</small></button><button class="btn ic" id="fFol" title="Seguir: dois pontos na mesma linha acompanham o traçado dela">↝<small>Seguir</small></button>');
  $('dbar').insertAdjacentHTML('afterbegin', '<div id="dseg"><button type="button" data-how="pts">👆 Traçar tocando</button><button type="button" data-how="tub">〰 Tubulação inteira</button></div>');
  [['fGps', '📍', 'Aqui'], ['fUndo', '↶', 'Desfazer'], ['fMove', '✥', 'Mover'], ['fCancel', '✕', 'Cancelar']].forEach(([id, i, t]) => { const b = $(id); b.classList.add('ic'); b.innerHTML = i + '<small>' + t + '</small>'; });
  const _db = drawBar;
  drawBar = function () { _db.apply(this, arguments); try { dbUpd(); } catch (e) { } };
  function dbUpd() {
    const on = mode === 'poly' || mode === 'edit' || mode === 'mvpt', tub = !!(RAP && RAP.k === 'a' && RAP.how === 'tub' && mode === 'poly');
    $('fSnap').style.display = on && !shp && !tub ? '' : 'none'; $('fSnap').classList.toggle('on', snapOn());
    $('fFol').style.display = mode === 'poly' && snapOn() && !WK && !shp && !tub ? '' : 'none'; $('fFol').classList.toggle('on', folOn());
    $('dseg').style.display = mode === 'poly' && RAP && RAP.k === 'a' ? '' : 'none'; qa('#dseg button').forEach(b => b.classList.toggle('on', b.dataset.how === (tub ? 'tub' : 'pts')));
    ['fClose', 'fUndo', 'fGps'].forEach(id => { if (tub) $(id).style.display = 'none'; });
    if (!tub) { $('fClose').style.display = ''; $('fUndo').style.display = ''; }
    // rótulos curtos para caber numa linha só
    if (mode === 'poly') $('fClose').textContent = lineKind() ? '✓ Concluir' : '✓ Fechar'; else if (mode === 'edit') $('fClose').textContent = '✓ Salvar'; else if (mode === 'mvpt') $('fClose').textContent = '✓ Pronto';
    $('fCancel').lastChild.textContent = RAP && mode === 'poly' ? (draft.length ? 'Limpar' : 'Sair') : 'Cancelar';
  }
  $('fSnap').onclick = () => { S.snap = !snapOn(); save(); HSN = null; LSN = null; drawBar(); toast(S.snap ? '🧲 Ímã ligado: o ponto gruda no canto, na linha ou no marcador mais perto do toque.' : 'Ímã desligado: o ponto fica exatamente onde você tocar.'); };
  $('fFol').onclick = () => { if (lineKind()) S.folL = !folOn(); else S.folA = !folOn(); save(); drawBar(); toast(folOn() ? '↝ Seguir ligado: dois pontos seguidos na mesma linha ou contorno acompanham o traçado dela.' : 'Seguir desligado: os pontos se ligam em reta.'); };
  $('dseg').onclick = e => {
    const b = e.target.closest('[data-how]'); if (!b || !RAP || RAP.k !== 'a' || RAP.how === b.dataset.how) return; RAP.how = b.dataset.how; RAP.cfg.how = RAP.how; S.rapA = Object.assign(S.rapA || {}, { how: RAP.how });
    draft = []; FB = []; LSN = null; save(); drawBar();
    toast(RAP.how === 'tub' ? 'Toque numa tubulação: os aspersores são criados nela toda.' : 'Toque nos pontos da linha e depois em Concluir.');
  };
  $('fCancel').onclick = () => { if (RAP && mode === 'poly' && draft.length) { draft = []; FB = []; LSN = null; drawBar(); return; } cancelDraw(); };
  $('bCancel').onclick = () => cancelDraw();
  const _cd = cancelDraw;
  cancelDraw = function () { RAP = null; LSN = null; FB = []; HSN = null; return _cd.apply(this, arguments); };

  /* =========================================================
     8. MODO SÉRIE
     ========================================================= */
  // próximo número livre: "Linha" + ["Linha 1", "Linha 4"] -> 5
  function nextNum(base, names) {
    const re = new RegExp('^' + escRe(base.trim()) + '\\s*(\\d+)$', 'i'); let mx = 0;
    names.forEach(n => { n = String(n || '').trim(); if (n.toLowerCase() === base.trim().toLowerCase()) mx = Math.max(mx, 1); const m = re.exec(n); if (m) mx = Math.max(mx, +m[1]); });
    return mx + 1;
  }
  const splitNum = name => { const m = /^(.*?)\s*(\d+)$/.exec(String(name || '').trim()); return m && m[1] ? m[1] : String(name || '').trim(); };
  const aspNames = () => { const s = new Set(); S.points.forEach(p => { if (p.grp) s.add(p.gn || p.name.replace(/\s*\d+$/, '')); }); S.lines.forEach(l => s.add(l.name)); return [...s]; };
  window.G15chip = () => {
    const cb = $('mcCfg'); if (cb) cb.style.display = RAP && RAP.k !== 'm' ? '' : 'none';
    if (!RAP) return null;
    if (RAP.k === 'a') return '🌀 ' + RAP.base + ' ' + RAP.n + (RAP.how === 'tub' ? ' · toque numa tubulação' : ' · toque nos pontos');
    if (RAP.k === 'l') return '〰 ' + RAP.cfg.base + ' ' + RAP.n + ' · desenhe e conclua';
    if (RAP.k === 'm') return '📍 ' + RAP.cfg.base + ' ' + RAP.n + ' · toque no mapa';
    return null;
  };
  $('mcX').insertAdjacentHTML('beforebegin', '<button id="mcCfg" title="Ajustes da série">⚙</button>');
  $('mcCfg').onclick = async () => {
    if (!RAP) return;
    if (RAP.k === 'a') { const c = await aspCfg(false); if (c && RAP) { RAP.cfg = c; RAP.base = c.base; RAP.n = c.n; RAP.how = c.how; S.rapA = rapSave(c); save(); draft = []; FB = []; LSN = null; drawBar(); } }
    if (RAP.k === 'l') {
      const r = await _lineDlg(Object.assign({ name: RAP.cfg.base + ' ' + RAP.n }, RAP.cfg.data)); if (!r || !RAP) return;
      const base = splitNum(r.name), m = /(\d+)$/.exec(r.name); delete r.ser; const data = Object.assign({}, r); delete data.name;
      RAP.cfg = { base, data }; RAP.n = m ? +m[1] : nextNum(base, S.lines.map(x => x.name)); save(); drawBar();
    }
  };

  /* ---------- aspersores ---------- */
  const rapSave = c => { const o = Object.assign({}, c); delete o.n; return o; };
  function aspCfg(first) {
    const c = Object.assign({ base: 'Linha', esp: 12, off: 0, r: '', how: 'pts', tub: true, nm: false, layer: S.al || 'l0' }, S.rapA || {});
    if (c.gid && !S.groups.some(g => g.id === c.gid)) delete c.gid;
    const nx = RAP && RAP.k === 'a' ? RAP.n : nextNum(c.base, aspNames());
    return X14.vdlg('<form class="acfg"><h2>Linhas de aspersores</h2><p class="hint">Configure uma vez. Depois, cada linha é salva na hora com o nome numerado, sem perguntar de novo.</p>' +
      '<div class="seg2"><label><input type="radio" name="how" value="pts"' + (c.how !== 'tub' ? ' checked' : '') + '><span>👆 Traçar tocando</span></label><label><input type="radio" name="how" value="tub"' + (c.how === 'tub' ? ' checked' : '') + '><span>〰 Tubulação inteira</span></label></div>' +
      '<p class="hint htub">Toque numa tubulação já desenhada e os aspersores são criados ao longo dela toda.</p><p class="hint hpts">Toque nos pontos da linha. Com o ímã e o “Seguir”, dois toques numa tubulação acompanham o traçado dela.</p>' +
      '<div class="row"><div><label>Nome</label><input name="base" value="' + esc(c.base) + '"></div><div style="flex:.6"><label>Próximo nº</label><input name="n" type="number" inputmode="numeric" min="1" value="' + nx + '"></div></div>' +
      '<div class="row"><div><label>Espaçamento (m)</label><input name="esp" inputmode="decimal" value="' + esc(c.esp) + '"></div><div><label>1º aspersor a (m)</label><input name="off" inputmode="decimal" value="' + esc(c.off) + '"></div><div><label>Alcance (m)</label><input name="r" inputmode="decimal" placeholder="opcional" value="' + esc(c.r) + '"></div></div>' +
      '<label class="ck tubk"><input type="checkbox" name="tub"' + (c.tub ? ' checked' : '') + '> Salvar o traçado também como tubulação</label>' +
      '<label class="ck"><input type="checkbox" name="nm"' + (c.nm ? ' checked' : '') + '> Mostrar o nome das linhas no mapa</label>' +
      '<label style="margin-top:8px">Camada</label><select name="l">' + S.layers.map(x => '<option value="' + x.id + '"' + (c.layer === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
      G15grpSel(c.gid) +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn pri">' + (first ? 'Começar' : 'Salvar') + '</button></div></form>', (d, done) => {
        d.querySelector('[data-x]').onclick = () => done(null);
        d.querySelector('form').onsubmit = e => {
          e.preventDefault(); const f = new FormData(e.target), esp = n2(f.get('esp'));
          if (!(esp >= .5)) return toast('Espaçamento inválido (mínimo 0,5 m).');
          const gv = f.get('g') === '+' ? '+' + (f.get('gn') || '') : f.get('g');
          done({ base: (f.get('base') || '').trim() || 'Linha', n: Math.max(1, parseInt(f.get('n'), 10) || 1), esp, off: Math.max(0, n2(f.get('off')) || 0), r: n2(f.get('r')) || '', how: f.get('how') === 'tub' ? 'tub' : 'pts', tub: !!f.get('tub'), nm: !!f.get('nm'), layer: f.get('l'), gid: G15gid(gv) });
        };
      });
  }
  const _aspOrig = $('bAsp').onclick;
  $('bAsp').onclick = async function () {
    if (T) return toast('Finalize a gravação antes de desenhar.');
    const c = await aspCfg(true); if (!c) return;
    S.rapA = rapSave(c); save();
    _aspOrig.call(this);
    if (mode !== 'poly') return;
    RAP = { k: 'a', base: c.base, n: c.n, how: c.how, cfg: c }; FB = []; LSN = null; drawBar();
    toast(c.how === 'tub' ? 'Toque numa tubulação para criar os aspersores nela toda. ✕ para sair.' : 'Toque nos pontos da linha e em “Concluir linha”. A próxima já começa em seguida. ✕ para sair.');
  };
  function aspMake(c, name, cfg, tl) {
    const d = Math.max(.5, n2(cfg.esp) || 12), P = along(c, d, n2(cfg.off) || 0);
    if (!P.length) { toast('Linha curta demais para esse espaçamento.'); return null; }
    if (P.length > 1500) { toast('Aspersores demais nessa linha (' + P.length + '). Confira o espaçamento.'); return null; }
    const g = uid2(), lay = cfg.layer || S.al || 'l0';
    P.forEach((q, i) => { const o = { id: uid2(), type: 'aspersor', name: name + ' · ' + (i + 1), gn: name, lng: q[0], lat: q[1], grp: g, r: n2(cfg.r) || 0, layer: lay }; if (cfg.gid) o.gid = cfg.gid; if (tl) o.tl = tl; S.points.push(o); });
    let lid = null;
    if (!tl && cfg.tub) { lid = uid2(); const L = { id: lid, name, kind: 'tub', sub: 1, c: c.map(q => q.slice()), layer: lay, diam: '', prof: '', obs: '', ag: g, hName: !cfg.nm }; if (cfg.gid) L.gid = cfg.gid; S.lines.push(L); }
    return { g, lid, n: P.length };
  }
  function aspUndo(r) { S.points = S.points.filter(p => p.grp !== r.g); if (r.lid) S.lines = S.lines.filter(l => l.id !== r.lid); if (r.lg) delete r.lg.gid; if (RAP && RAP.k === 'a') RAP.n--; save(); render(); drawBar(); draw(); }
  function aspFromLine(l) {
    const ex = S.points.filter(p => p.tl === l.id).length;
    if (ex && !confirm('“' + l.name + '” já tem ' + ex + ' aspersores. Criar mais uma linha de aspersores nela?')) return;
    const name = RAP.base + ' ' + RAP.n, r = aspMake(l.c, name, RAP.cfg, l.id); if (!r) return;
    if (RAP.cfg.gid && !l.gid) { l.gid = RAP.cfg.gid; r.lg = l; }
    RAP.n++; FLASHL = { l, t: Date.now() }; save(); render(); drawBar(); draw(); setTimeout(draw, 1000);
    toastU(name + ' · ' + r.n + ' aspersores em “' + l.name + '”', () => aspUndo(r));
  }

  /* ---------- marcadores ---------- */
  window.G15serM = r => {
    const base = splitNum(r.name), n = nextNum(base, S.points.filter(p => !p.grp).map(p => p.name));
    cancelDraw(); mode = 'point';
    RAP = { k: 'm', n, cfg: { base, type: r.type, layer: r.layer, gid: r.gid, hName: r.hName } }; drawBar();
    toast('Modo série: cada toque no mapa cria “' + base + ' ' + n + '”, “' + base + ' ' + (n + 1) + '”… ✕ para sair.');
  };
  function serMarker(x, y) {
    const s = snapOn() ? snapFind(x, y) : null, g = s ? s.g : ll(x, y), c = RAP.cfg, name = c.base + ' ' + RAP.n;
    const o = { id: uid2(), type: c.type, name, lng: g[0], lat: g[1], layer: c.layer || S.al || 'l0' }; if (c.hName) o.hName = true; if (c.gid) o.gid = c.gid;
    S.points.push(o); RAP.n++; FLASH = { g: g.slice(), t: Date.now() }; save(); render(); draw(); setTimeout(draw, 750);
    toastU(name + ' ✓', () => { S.points = S.points.filter(p => p !== o); if (RAP && RAP.k === 'm') RAP.n--; save(); render(); draw(); });
  }

  /* ---------- linhas (tubulação / fiação) ---------- */
  const _lineDlg = lineDlg;
  lineDlg = async function (l) { const r = await _lineDlg(l); if (r) delete r.ser; return r; };

  // Concluir: aspersores e linhas em série salvam na hora
  const _done = $('bDone').onclick;
  $('bDone').onclick = async function () {
    if (mode === 'poly' && drawKind === 'a' && RAP && RAP.k === 'a') {
      if (RAP.how === 'tub') return;
      if (draft.length < 2) return toast('Marque pelo menos 2 pontos.');
      if (window._cont && draft.length > 3) draft = simp(draft, .7);
      const name = RAP.base + ' ' + RAP.n, r = aspMake(draft, name, RAP.cfg); if (!r) return;
      RAP.n++; draft = []; FB = []; LSN = null; save(); render(); drawBar();
      toastU(name + ' · ' + r.n + ' aspersores ✓', () => aspUndo(r)); return;
    }
    if (mode === 'poly' && drawKind === 'l') {
      if (draft.length < 2) return;
      if (window._cont && draft.length > 3) draft = simp(draft, .7);
      if (RAP && RAP.k === 'l') {
        const name = RAP.cfg.base + ' ' + RAP.n, L = Object.assign({}, RAP.cfg.data, { id: uid2(), name, c: draft.slice() });
        S.lines.push(L); RAP.n++; draft = []; FB = []; LSN = null; save(); render(); drawBar();
        toastU(name + ' ✓', () => { S.lines = S.lines.filter(x => x !== L); if (RAP && RAP.k === 'l') RAP.n--; save(); render(); drawBar(); draw(); }); return;
      }
      const r = await _lineDlg(null); if (!r) return; const ser = r.ser; delete r.ser;
      S.lines.push(Object.assign({ id: uid2(), c: draft.slice(), layer: S.al || 'l0' }, r));
      if (ser) {
        const base = splitNum(r.name), data = Object.assign({}, r); delete data.name; data.layer = r.layer || S.al || 'l0';
        const n = nextNum(base, S.lines.map(x => x.name));
        draft = []; FB = []; LSN = null; save(); render();
        RAP = { k: 'l', n, cfg: { base, data } }; drawBar();
        toast('Modo série: desenhe a próxima e toque em Concluir. Ela vai se chamar “' + base + ' ' + n + '”.'); return;
      }
      relink(); save(); cancelDraw(); render(); toast('Salvo.'); return;
    }
    return _done.apply(this, arguments);
  };

  /* =========================================================
     9. GRUPOS
     ========================================================= */
  const grpOpts = gid => '<option value="">— Sem grupo —</option>' + S.groups.map(g => '<option value="' + g.id + '"' + (g.id === gid ? ' selected' : '') + '>' + esc(g.name) + '</option>').join('') + '<option value="+">＋ Novo grupo…</option>';
  window.G15grpSel = gid => '<label style="margin-top:8px">Grupo</label><select name="g">' + grpOpts(gid) + '</select><div class="gnw"><input name="gn" placeholder="Nome do novo grupo (ex.: Irrigação setor 1)" style="margin-top:6px"></div>';
  window.G15grpFld = gid => [{ k: 'g', l: 'Grupo', s: [['', '— Sem grupo —']].concat(S.groups.map(g => [g.id, g.name]), [['+', '＋ Novo grupo…']]), v: gid || '' }, { k: 'gn', l: 'Nome do novo grupo', v: '' }];
  // '' = sem grupo; '+Nome' = cria (ou reaproveita pelo nome); id = existente
  window.G15gid = v => {
    if (!v) return undefined; v = String(v);
    if (v[0] === '+') {
      const n = v.slice(1).trim() || ('Grupo ' + (S.groups.length + 1)), ex = S.groups.find(g => g.name.toLowerCase() === n.toLowerCase());
      if (ex) return ex.id; const g = { id: uid2(), name: n }; S.groups.push(g); return g.id;
    }
    return S.groups.some(g => g.id === v) ? v : undefined;
  };
  // membros do grupo; aspersores de uma mesma linha contam como um item
  function members(gid) {
    const L = [], ag = {};
    S.points.forEach(o => { if (o.gid !== gid) return; if (o.grp) (ag[o.grp] = ag[o.grp] || []).push(o); else L.push({ k: 'm', o }); });
    S.paddocks.forEach(o => o.gid === gid && L.push({ k: 'p', o }));
    S.lines.forEach(o => { if (o.gid === gid && !(o.ag && ag[o.ag])) L.push({ k: 'l', o }); });
    S.restr.forEach(o => o.gid === gid && L.push({ k: 'r', o }));
    S.terras.forEach(o => o.gid === gid && L.push({ k: 't', o }));
    Object.keys(ag).forEach(id => L.push({ k: 'a', id, pts: ag[id], o: ag[id][0] }));
    return L;
  }
  // põe/tira do grupo; aspersores e a tubulação da mesma linha andam juntos
  function setGid(items, gid) {
    const put = o => { if (gid) o.gid = gid; else delete o.gid; };
    items.forEach(q => {
      const grp = q.k === 'a' ? q.id : (q.k === 'm' && q.o.grp) ? q.o.grp : (q.k === 'l' && q.o.ag) ? q.o.ag : null;
      if (q.o) put(q.o);
      if (grp) { S.points.forEach(p => { if (p.grp === grp) put(p); }); S.lines.forEach(l => { if (l.ag === grp) put(l); }); }
    });
  }
  const KSUB = { m: ['marcador', 'marcadores'], a: ['linha de aspersores', 'linhas de aspersores'], p: ['área', 'áreas'], l: ['linha', 'linhas'], r: ['restrição', 'restrições'], t: ['terra', 'terras'] };
  function summ(M) {
    if (!M.length) return 'vazio'; const c = {}; M.forEach(q => c[q.k] = (c[q.k] || 0) + 1);
    return Object.keys(KSUB).filter(k => c[k]).map(k => c[k] + ' ' + KSUB[k][c[k] > 1 ? 1 : 0]).join(' · ');
  }
  const coordsOf = M => M.flatMap(q => q.k === 'a' ? q.pts.map(p => [p.lng, p.lat]) : q.k === 'm' ? [[q.o.lng, q.o.lat]] : q.o.c || []);
  const ICO = {
    folder: '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M2.5 6.5a2 2 0 0 1 2-2h4.6l2 2.2h8.4a2 2 0 0 1 2 2v9.8a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" fill="#f4b740"/><path d="M2.5 9h19v9.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2z" fill="#f7c95c"/></svg>',
    eye: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    eyeX: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 3l18 18M10.6 5.1A10.6 10.6 0 0 1 12 5c6.5 0 10.5 7 10.5 7a17 17 0 0 1-3.2 3.9M6.1 6.4C3.3 8.3 1.5 12 1.5 12s4 7 10.5 7c1.7 0 3.2-.4 4.5-1.1M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'
  };
  function memIco(q) {
    if (q.k === 'p') return X14.tileHtml(q.o, 26);
    if (q.k === 'm' || q.k === 'a') return X14.icoHtml(q.o.type, 26);
    return '<span class="ico gmc" style="width:26px;height:26px">' + (q.k === 'l' ? (q.o.kind === 'fio' ? '⚡' : '〰') : q.k === 'r' ? '⛔' : '🏞') + '</span>';
  }
  function memRow(q) {
    const nm = q.k === 'a' ? (q.o.gn || q.o.name.replace(/\s*\d+$/, '')) : q.o.name;
    const sub = q.k === 'a' ? q.pts.length + ' aspersores' : q.k === 'p' ? (q.o.kind === 'e' ? 'Estrutura' : 'Piquete') + ' · ' + ha(pArea(q.o.c)) : q.k === 'l' ? (q.o.kind === 'fio' ? 'Fiação' : 'Tubulação') + ' · ' + fmtD(pLen(q.o.c)) : q.k === 'm' ? esc(X14.mkOf(q.o.type)[2]) : q.k === 'r' ? 'Restrição' : 'Terra';
    const open = q.k === 'a' ? 'data-ga="fita:' + q.id + '"' : 'data-info="' + q.k + ':' + q.o.id + '"';
    return '<div class="gmi"><button type="button" class="gmb" ' + open + '>' + memIco(q) + '<span><b>' + esc(nm) + '</b><small>' + sub + '</small></span></button><button type="button" class="gmx" data-ga="out:' + q.k + ':' + (q.k === 'a' ? q.id : q.o.id) + '" title="Tirar do grupo">✕</button></div>';
  }
  function grpRow(g) {
    const M = members(g.id);
    return '<div class="gr' + (g.open ? ' open' : '') + (g.hide ? ' hid' : '') + '"><div class="grh"><button type="button" class="grt" data-ga="tog:' + g.id + '"><span class="chev">›</span>' + ICO.folder + '<span class="t"><b>' + esc(g.name) + '</b><small>' + summ(M) + (g.hn ? ' · nomes ocultos' : '') + '</small></span></button>' +
      '<button type="button" class="grv" data-ga="vis:' + g.id + '" title="' + (g.hide ? 'Mostrar no mapa' : 'Ocultar no mapa') + '">' + (g.hide ? ICO.eyeX : ICO.eye) + '</button><button type="button" class="grm" data-ga="menu:' + g.id + '" title="Opções do grupo">⋯</button></div>' +
      (g.open ? '<div class="grb">' + (M.length ? M.map(memRow).join('') : '<div class="ghint">Grupo vazio. Toque num item › Agrupar, ou use Selecionar vários › Agrupar.</div>') + '</div>' : '') + '</div>';
  }
  function grpSecInit() {
    if ($('lGrp')) return; const lp = $('lP'), h = lp && lp.previousElementSibling; if (!h) return;
    h.insertAdjacentHTML('beforebegin', '<h3 id="hGrp">Grupos</h3><div id="lGrp"></div>');
  }
  function renderGrp() {
    const L = $('lGrp'); if (!L) return;
    L.innerHTML = S.groups.map(grpRow).join('') + (S.groups.length ? '' : '<div class="ghint">Junte itens parecidos (ex.: as linhas de aspersores de um setor) para limpar a lista e mostrar ou ocultar tudo de uma vez.</div>') + '<button type="button" class="btn s gnew" data-ga="new">＋ Novo grupo</button>';
  }
  // itens que estão num grupo saem das listas por tipo (aparecem só dentro do grupo)
  function hideGrouped() {
    if (!S.groups.length) return;
    const has = (arr, id) => { if (!id) return false; const o = arr.find(x => x.id === id); return !!(o && grpOf(o)); };
    const at = (r, a) => { const b = r.querySelector('[' + a + ']'); return b && b.getAttribute(a); };
    const rm = (lid, fn) => {
      const L = $(lid); if (!L) return; let n = 0;
      qa(':scope > .li', L).forEach(r => { if (fn(r)) { r.remove(); n++; } });
      if (n && !L.querySelector('.li')) L.insertAdjacentHTML('beforeend', '<div class="empty">Tudo daqui está em grupos (veja em Grupos).</div>');
    };
    rm('lP', r => has(S.paddocks, at(r, 'data-z'))); rm('lE', r => has(S.paddocks, at(r, 'data-z')));
    rm('lPt', r => { const g = at(r, 'data-gz'); if (g) { const p = S.points.find(x => x.grp === g); return !!(p && grpOf(p)); } return has(S.points, at(r, 'data-zp')); });
    rm('lL', r => has(S.lines, at(r, 'data-lz'))); rm('lR', r => has(S.restr, at(r, 'data-rz'))); rm('lT', r => has(S.terras, at(r, 'data-tz')));
  }
  async function grpAssign(items, title) {
    const cur = items.length === 1 ? (items[0].o && items[0].o.gid) || '' : '';
    const r = await ask(title || 'Agrupar', [{ k: 'g', l: 'Grupo', s: [['', '— Sem grupo —']].concat(S.groups.map(g => [g.id, g.name]), [['+', '＋ Novo grupo…']]), v: cur || (S.groups.length ? S.groups[S.groups.length - 1].id : '+') }, { k: 'gn', l: 'Nome do novo grupo', v: '' }], 'Salvar');
    if (!r) return false;
    const gid = G15gid(r.g === '+' ? '+' + (r.gn || '') : r.g); setGid(items, gid); save(); render(); draw();
    toast(gid ? 'No grupo “' + grpOf({ gid }).name + '”.' : 'Fora de grupos.'); return true;
  }
  async function grpMenu(g) {
    const M = members(g.id);
    const a = await pickArea(g.name + ' · ' + summ(M), [['fit', '⤢ Ver no mapa'], ['vis', g.hide ? '👁 Mostrar no mapa' : '🙈 Ocultar no mapa'], ['hn', g.hn ? '🏷 Mostrar os nomes no mapa' : '🏷 Ocultar os nomes no mapa'], ['ren', '✎ Renomear'], ['ung', '📤 Desfazer o grupo (os itens continuam)'], ['del', '🗑 Excluir o grupo e tudo dentro dele']]);
    if (!a) return;
    if (a === 'fit') { const c = coordsOf(M); if (c.length) fitPts(c); else toast('Grupo vazio.'); return; }
    if (a === 'vis') g.hide = !g.hide;
    if (a === 'hn') g.hn = !g.hn;
    if (a === 'ren') { const r = await ask('Renomear grupo', [{ k: 'n', l: 'Nome', v: g.name }]); if (!r || !r.n.trim()) return; g.name = r.n.trim(); }
    if (a === 'ung') { if (!confirm('Desfazer o grupo “' + g.name + '”? Os itens voltam para as listas normais.')) return; setGid(M, undefined); S.groups = S.groups.filter(x => x !== g); }
    if (a === 'del') {
      const pts = coordsOf(M).length; if (!M.length) { S.groups = S.groups.filter(x => x !== g); save(); render(); return; }
      if (!confirm('Excluir o grupo “' + g.name + '” e os itens dele (' + summ(M) + ')?')) return;
      UND = JSON.stringify(S);
      ['paddocks', 'points', 'lines', 'restr', 'terras'].forEach(k => { S[k] = S[k].filter(o => o.gid !== g.id); });
      S.groups = S.groups.filter(x => x !== g); save(); render(); draw(); toastU('Grupo excluído (' + pts + ' pontos).', undoDelete); return;
    }
    save(); render(); draw();
  }
  $('s-map').addEventListener('click', async e => {
    const b = e.target.closest('[data-ga]'); if (!b) return; e.stopPropagation();
    const [a, x, y] = b.dataset.ga.split(':'), g = S.groups.find(q => q.id === x);
    if (a === 'tog' && g) { g.open = !g.open; save(); renderGrp(); colApply(); }
    if (a === 'vis' && g) { g.hide = !g.hide; save(); renderGrp(); draw(); toast(g.hide ? '“' + g.name + '” oculto no mapa.' : '“' + g.name + '” visível no mapa.'); }
    if (a === 'menu' && g) grpMenu(g);
    if (a === 'new') { const r = await ask('Novo grupo', [{ k: 'n', l: 'Nome (ex.: Irrigação setor 1)' }], 'Criar'); if (r && r.n.trim()) { G15gid('+' + r.n.trim()); S.groups[S.groups.length - 1].open = 1; save(); render(); } }
    if (a === 'fita') { const pts = S.points.filter(p => p.grp === x); if (pts.length) fitPts(pts.map(p => [p.lng, p.lat])); }
    if (a === 'out') {
      if (x === 'a') setGid([{ k: 'a', id: y }], undefined);
      else { const arr = { p: S.paddocks, l: S.lines, r: S.restr, t: S.terras, m: S.points }[x], o = arr && arr.find(q => q.id === y); if (o) setGid([{ k: x, o }], undefined); }
      save(); render(); draw();
    }
  });
  // seleção de vários: agrupar
  $('sClr').insertAdjacentHTML('beforebegin', '<button class="btn" id="sGrp">🗂 Agrupar</button>');
  $('sGrp').onclick = async () => {
    if (!SEL.size) return toast('Selecione primeiro (arraste no mapa).');
    const it = [...SEL].map(key => { const k = key[0], o = SK[k] && SK[k]().find(q => q.id === key.slice(2)); return o ? { k, o } : null; }).filter(Boolean);
    if (await grpAssign(it, 'Agrupar ' + it.length + ' item(ns)')) { SEL.clear(); selBar(); draw(); }
  };
  // ficha do item: grupo, nome no mapa, outro marcador no mesmo ponto
  window.G15info = (k, o, row, act) => {
    if (k === 'me') return;
    if (k === 'm') {
      const c = CL.get(o.id); if (c && c.n > 1) row('No mesmo ponto', c.ids.filter(x => x !== o).map(x => esc(x.name)).join(', '));
      if (o.grp) row('Linha', esc(o.gn || o.name.replace(/\s*[·]?\s*\d+$/, '')) + ' · ' + S.points.filter(p => p.grp === o.grp).length + ' aspersores');
    }
    const g = grpOf(o); if (g) row('Grupo', esc(g.name));
    act('🗂', g ? 'Trocar grupo' : 'Agrupar', 'data-ia="grp"');
    if ((k === 'm' && o.type !== 'aspersor') || k === 'l') act('🏷', o.hName ? 'Mostrar nome' : 'Ocultar nome', 'data-ia="hn"');
    if (k === 'm') act('＋', 'Outro aqui', 'data-ia="addhere"');
  };
  window.G15act = (a, k, o) => {
    if (a === 'grp') grpAssign([{ k, o }]);
    if (a === 'hn') { o.hName = !o.hName; save(); render(); draw(); toast(o.hName ? 'Nome oculto no mapa.' : 'Nome visível no mapa.'); }
    if (a === 'addhere') X14.newMarkerAt([o.lng, o.lat]);
  };

  /* =========================================================
     10. "ITENS DO MAPA": subseções recolhíveis
     ========================================================= */
  const COL = new Set(LS.get('gleba_col', []));
  function itensGb() { const d = qa('#s-map details.grp').find(x => x.querySelector('summary').textContent.includes('Itens do mapa')); return d && d.querySelector('.gb'); }
  function colInit() {
    const gb = itensGb(); if (!gb) return;
    if (!$('colAll')) gb.insertAdjacentHTML('afterbegin', '<div id="colAll"><button type="button" data-cal="1">Recolher tudo</button><button type="button" data-cal="0">Expandir tudo</button></div>');
    qa(':scope > h3', gb).forEach(h => {
      if (h.dataset.k) return; h.dataset.k = h.textContent.trim(); h.classList.add('colh3');
      h.innerHTML = '<span class="cv">›</span><span class="ct">' + esc(h.dataset.k) + '</span><span class="cn"></span>';
      h.onclick = () => { const k = h.dataset.k; if (COL.has(k)) COL.delete(k); else COL.add(k); LS.set('gleba_col', [...COL]); colApply(); };
    });
    colApply();
  }
  function colApply() {
    qa('#s-map h3.colh3').forEach(h => {
      const off = COL.has(h.dataset.k); h.classList.toggle('off', off); let n = h.nextElementSibling, c = 0;
      while (n && n.tagName !== 'H3') { n.classList.toggle('colx', off); c += n.querySelectorAll(':scope > .li, :scope > .gr').length; n = n.nextElementSibling; }
      h.querySelector('.cn').textContent = c || '';
    });
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('#colAll [data-cal]'); if (!b) return;
    qa('#s-map h3.colh3').forEach(h => { if (b.dataset.cal === '1') COL.add(h.dataset.k); else COL.delete(h.dataset.k); });
    LS.set('gleba_col', [...COL]); colApply();
  });

  /* =========================================================
     10b. VERSÃO LIMPA: só as demarcações (sem nomes, ícones de áreas e pinos)
     Camadas, categorias, grupos e itens ocultos continuam valendo.
     ========================================================= */
  const CLN = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 8l7-4.5 9 4-2.5 12h-11z"/><path d="M11 3.5l-1.6 16.5" stroke-dasharray="2.4 2.4"/></svg>';
  $('rail').querySelector('[data-r="layers"]').insertAdjacentHTML('afterend', '<button id="rClean" title="Versão limpa: só as demarcações (H)">' + CLN + '</button>');
  function setClean(on) {
    S.clean = !!on; save(); $('rClean').classList.toggle('on', S.clean); draw();
    toast(S.clean ? 'Versão limpa: só as demarcações. Toque de novo para voltar.' : 'Versão completa: nomes e ícones de volta.');
  }
  $('rClean').onclick = () => setClean(!S.clean);
  addEventListener('keydown', e => { const t = document.activeElement && document.activeElement.tagName; if (/INPUT|TEXTAREA|SELECT/.test(t) || e.ctrlKey || e.metaKey || e.altKey || qa('dialog[open]').length) return; if (e.key === 'h' || e.key === 'H') { e.preventDefault(); setClean(!S.clean); } });
  // ícone da área (piquete/estrutura) some na versão limpa
  { const f = window.drawFnV14; window.drawFnV14 = function () { if (S.clean) return; return f.apply(this, arguments); }; }

  /* =========================================================
     11. PAINEL DE CAMADAS: nomes e nitidez
     ========================================================= */
  const lpG = X14.lpop.get();
  X14.lpop.set(function () {
    let h = lpG();
    const nit = '<div class="lh2">Nitidez da imagem</div><div class="seg">' + [[0, 'Econômica'], [1, 'Equilibrada'], [2, 'Máxima']].map(v => '<button data-lp="mq:' + v[0] + '" class="' + (mq() === v[0] ? 'on' : '') + '">' + v[1] + '</button>').join('') + '</div>';
    const nms = '<div class="lh2">Nomes no mapa</div><div class="chips"><div class="chip ' + (S.mNames === false ? 'off' : '') + '" data-lp="nm:m">Marcadores</div><div class="chip ' + (S.lNames === false ? 'off' : '') + '" data-lp="nm:l">Linhas</div></div>';
    const A = '<div class="lh2">Mostrar no mapa</div>', B = '<div class="lh2">Sobreposição do trajeto</div>';
    h = h.includes(A) ? h.replace(A, nit + A) : h + nit;
    h = h.includes(B) ? h.replace(B, nms + B) : h + nms;
    const cl = '<div class="lh2">Versão limpa</div><div class="seg"><button data-lp="cl:0" class="' + (S.clean ? '' : 'on') + '">Completa</button><button data-lp="cl:1" class="' + (S.clean ? 'on' : '') + '">Só demarcações</button></div>' +
      (S.clean ? '<div class="lh2">Marcadores na versão limpa</div><div class="seg"><button data-lp="cm:dot" class="' + (S.cleanM !== 'off' ? 'on' : '') + '">Pontinhos</button><button data-lp="cm:off" class="' + (S.cleanM === 'off' ? 'on' : '') + '">Ocultos</button></div>' : '');
    const M = '<div class="lh2">Mostrar no mapa</div>';
    return h.includes(M) ? h.replace(M, cl + M) : h + cl;
  });
  $('lpop').addEventListener('click', e => {
    const b = e.target.closest('[data-lp^="nm:"],[data-lp^="mq:"],[data-lp^="cl:"],[data-lp^="cm:"]'); if (!b) return; e.stopPropagation();
    const [a, v] = b.dataset.lp.split(':');
    if (a === 'cl') { setClean(v === '1'); $('lpop').innerHTML = X14.lpop.get()(); return; }
    if (a === 'cm') S.cleanM = v;
    else if (a === 'nm') { const k = v === 'm' ? 'mNames' : 'lNames'; S[k] = S[k] === false; toast((v === 'm' ? 'Nomes dos marcadores ' : 'Nomes das linhas ') + (S[k] === false ? 'ocultos.' : 'visíveis.')); }
    else { S.mq = +v; if ($('mqSel')) $('mqSel').value = v; toast(['Econômica: gasta menos dados.', 'Equilibrada.', 'Máxima: a imagem usa toda a resolução da tela.'][+v]); }
    save(); draw(); $('lpop').innerHTML = X14.lpop.get()();
  }, true);

  /* =========================================================
     12. DESENHOS EXTRAS NO MAPA
     ========================================================= */
  function ring(g, col, r) { const s = sp(g[0], g[1]); ctx.beginPath(); ctx.arc(s[0], s[1], r || 13, 0, 7); ctx.lineWidth = 3; ctx.strokeStyle = col; ctx.stroke(); }
  function paint15() {
    ctx.save();
    // modo tubulação inteira: realça as linhas que dá para tocar
    if (RAP && RAP.k === 'a' && RAP.how === 'tub' && mode === 'poly' && S.lay.l !== false) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      S.lines.forEach(l => { if (!lOn(l)) return; path(l.c); ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 10; ctx.stroke(); path(l.c); ctx.strokeStyle = l.kind === 'fio' ? '#ffd400' : '#2bb7ff'; ctx.lineWidth = 3; ctx.stroke(); });
    }
    if (FLASHL && Date.now() - FLASHL.t < 900) { ctx.lineCap = 'round'; path(FLASHL.l.c); ctx.strokeStyle = 'rgba(255,152,0,.85)'; ctx.lineWidth = 8; ctx.stroke(); }
    if (HSN) ring(HSN.g, '#ff9800');
    if (FLASH && Date.now() - FLASH.t < 700) ring(FLASH.g, '#ff9800', 15);
    ctx.restore();
  }
  const _pt = paint;
  paint = function () { try { warm(); } catch (e) { } _pt(); try { paint15(); } catch (e) { console.error(e); } };

  /* =========================================================
     13. CSS
     ========================================================= */
  css(`
*{touch-action:pan-x pan-y}#map{touch-action:none!important}
@media(pointer:coarse){input,select,textarea{font-size:16px!important}}
#utoast{position:fixed;left:50%;top:calc(64px + env(safe-area-inset-top,0px));transform:translateX(-50%);z-index:9999;display:none;align-items:center;gap:12px;background:#14201a;color:#fff;padding:8px 8px 8px 14px;border-radius:12px;box-shadow:0 4px 16px #0009;max-width:92vw;font-weight:600}
#utoast.on{display:flex}#utoast span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#utoast button{flex:none;border:0;background:#ffffff26;color:#9be7b4;font-weight:800;border-radius:8px;padding:8px 12px}
#dbar{right:10px!important;gap:6px!important;bottom:calc(10px + env(safe-area-inset-bottom,0px))!important;align-items:stretch}
#dbar .btn{min-width:0!important;padding:6px!important;border-radius:12px;height:52px}
#dbar .btn.ic{flex:0 0 50px!important;flex-direction:column;gap:3px;font-size:18px;line-height:1}#dbar .btn.ic small{font-size:10px;font-weight:700;white-space:nowrap}
#dbar #fClose{flex:1 1 0!important;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#dbar #fKey{flex:0 0 auto!important;padding:6px 10px!important}
#dbar .btn.on{background:var(--ac);border-color:var(--ac);color:#fff}#dbar #fCancel{color:var(--dn)}
#dseg{flex:0 0 100%;display:flex;background:rgba(16,24,19,.92);border-radius:12px;padding:3px;gap:3px;box-shadow:0 2px 8px #0007}
#dseg button{flex:1;border:0;background:none;color:#fff;font-weight:700;padding:9px 4px;border-radius:9px;font-size:13px}#dseg button.on{background:var(--ac)}
#mchip #mcCfg{flex:none;width:40px;height:40px;border:0;border-radius:12px;background:rgba(16,24,19,.9);color:#fff;font-size:18px;box-shadow:0 2px 8px #0007}
h3.colh3{display:flex;align-items:center;gap:6px;cursor:pointer;user-select:none;-webkit-user-select:none;padding:6px 0;margin:12px 0 4px}
h3.colh3 .cv{display:inline-block;transition:transform .15s;transform:rotate(90deg);font-size:15px;width:12px;text-align:center}h3.colh3.off .cv{transform:none}
h3.colh3 .cn{margin-left:auto;background:var(--bg);border:1px solid var(--ln);border-radius:99px;padding:0 8px;font-size:11px;min-width:24px;text-align:center}h3.colh3 .cn:empty{display:none}
.colx{display:none!important}
#colAll{display:flex;justify-content:flex-end;gap:4px;margin:2px 0 -4px}#colAll button{border:0;background:none;color:var(--ac);font-weight:600;font-size:12px;padding:6px}
.gr{border:1px solid var(--ln);border-radius:12px;margin-bottom:8px;overflow:hidden}.gr.hid .grt{opacity:.55}
.grh{display:flex;align-items:center}.grt{flex:1;min-width:0;display:flex;align-items:center;gap:8px;border:0;background:none;padding:9px 6px 9px 10px;text-align:left;color:var(--ink)}
.grt .chev{display:inline-block;transition:transform .15s;color:var(--mut);font-size:16px;width:10px}.gr.open .grt .chev{transform:rotate(90deg)}
.grt .t{min-width:0}.grt b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.grt small{color:var(--mut)}
.grv,.grm{flex:none;width:42px;height:42px;border:0;background:none;color:var(--mut);display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:800}.gr.hid .grv{color:var(--dn)}
.grb{border-top:1px solid var(--ln);padding:4px 6px 6px}
.gmi{display:flex;align-items:center}.gmb{flex:1;min-width:0;display:flex;align-items:center;gap:10px;border:0;background:none;padding:7px 4px;text-align:left;color:var(--ink)}.gmb span{min-width:0}.gmb b{display:block;font-size:13.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gmb small{color:var(--mut);font-size:12px}
.gmx{flex:none;width:34px;height:34px;border:0;background:none;color:var(--mut);font-size:14px}.gmc{display:inline-flex;align-items:center;justify-content:center;font-size:17px;background:var(--bg);border-radius:8px}
.ghint{color:var(--mut);font-size:12.5px;padding:4px 2px 8px}.gnew{margin:2px 0 6px}
.gnw{display:none}form:has(select[name=g] option[value="+"]:checked) .gnw{display:block}
#dform div:has(>input[name=gn]){display:none}#dform:has(select[name=g] option[value="+"]:checked) div:has(>input[name=gn]){display:block}
label.ck.ser{align-items:flex-start;background:var(--ac2);border-radius:10px;padding:10px;margin-top:10px}label.ck.ser input{margin-top:3px}label.ck.ser small{display:block;color:var(--mut);font-size:12px;margin-top:2px}
.acfg .hint{color:var(--mut);font-size:13px;margin:0 0 10px}
.seg2{display:flex;background:var(--bg);border-radius:10px;padding:3px;gap:3px;margin-bottom:6px}.seg2 label{flex:1;margin:0}.seg2 input{display:none}.seg2 span{display:block;text-align:center;padding:9px 4px;border-radius:8px;font-weight:700;color:var(--mut);font-size:13px}.seg2 input:checked+span{background:var(--ac);color:#fff}
.acfg .htub,.acfg:has(input[value=tub]:checked) .hpts{display:none}.acfg:has(input[value=tub]:checked) .htub{display:block}.acfg:has(input[value=tub]:checked) .tubk{display:none}
`);

  /* ---------- liga tudo ---------- */
  const _r = render;
  render = function () { _r(); try { $('rClean').classList.toggle('on', !!S.clean); grpSecInit(); renderGrp(); hideGrouped(); colInit(); if ($('mqSel')) $('mqSel').value = String(mq()); } catch (e) { console.error(e); } };
  window.addEventListener('gleba:loaded', () => { ns(); render(); });
  render(); draw();
})();
