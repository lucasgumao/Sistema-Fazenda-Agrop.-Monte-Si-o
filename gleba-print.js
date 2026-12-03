/* Gleba — impressão do mapa (v16)
   Imprime / salva só o MAPA, montado numa folha (A4 ou A3), com escolha do que aparece.
   Como funciona: o mapa é desenhado de novo fora da tela, num tamanho próprio para papel,
   usando o mesmo desenho do app (paint). Antes do desenho, o estado é trocado só durante
   aquela chamada (o que mostrar, nomes, áreas…) e depois volta exatamente como estava. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const css = t => document.head.insertAdjacentHTML('beforeend', '<style>' + t + '</style>');
  const LSK = 'gleba_prn';

  /* ---------- opções (lembradas entre impressões) ---------- */
  const DEF = {
    fr: 'view', pp: 'A4', or: 'auto', bm: 'sat', sz: 'm', title: 'Fazenda Agropecuária Monte Sião',
    ly: { p: 1, e: 1, t: 1, r: 1, m: 1, a: 1, l: 1, o: 1, rt: 1, me: 1, dr: 1, gps: 0 },
    lb: { n: 1, ha: 1, ic: 1, dim: 0 },
    sh: { hd: 1, sc: 1, nt: 1, lg: 1, ls: 0 }
  };
  let O = JSON.parse(JSON.stringify(DEF));
  try { const s = JSON.parse(localStorage.getItem(LSK) || 'null'); if (s) ['fr', 'pp', 'or', 'bm', 'sz', 'title'].forEach(k => { if (s[k] != null) O[k] = s[k]; }), ['ly', 'lb', 'sh'].forEach(k => Object.assign(O[k], s[k] || {})); } catch (e) { }
  const keep = () => { try { localStorage.setItem(LSK, JSON.stringify(O)); } catch (e) { } };

  const PAPER = { A4: [297, 210], A3: [420, 297] };
  const KMM = { p: .2, m: .25, g: .32 };          // mm de papel por pixel do mapa (tamanho de texto e ícones)
  const LAYS = [['p', 'Piquetes'], ['e', 'Estruturas'], ['t', 'Terras'], ['r', 'Restrições'], ['m', 'Marcadores'], ['a', 'Aspersores'], ['l', 'Tubulação e fiação'], ['o', 'Serviços do trator'], ['rt', 'Percursos'], ['me', 'Medições'], ['dr', 'Fotos de drone'], ['gps', 'Minha posição']];
  const LABS = [['n', 'Nomes'], ['ha', 'Áreas (ha)'], ['ic', 'Ícones dos piquetes'], ['dim', 'Medidas dos lados']];
  const SHS = [['hd', 'Título e data'], ['sc', 'Escala'], ['nt', 'Norte'], ['lg', 'Legenda'], ['ls', 'Lista de áreas']];

  /* ---------- dados: o que existe e o que entra ---------- */
  const arr = k => S[k] || [];
  const isAsp = p => p.type === 'aspersor';
  const sizeOk = p => { if (p.kind === 'e') return true; const a = pArea(p.c) / 1e4; return (S.minHa == null || a >= S.minHa) && (S.maxHa == null || a <= S.maxHa); };
  function has() {
    return {
      p: S.paddocks.some(p => p.kind !== 'e'), e: S.paddocks.some(p => p.kind === 'e'), t: arr('terras').length > 0, r: arr('restr').length > 0,
      m: S.points.some(p => !isAsp(p)), a: S.points.some(isAsp), l: S.lines.length > 0, o: S.ops.length > 0,
      rt: arr('routes').length > 0, me: arr('meas').length > 0, dr: arr('drones').length > 0, gps: !!me
    };
  }
  // itens que vão para a folha (respeita camadas, grupos, itens ocultos e filtros do mapa)
  function items(o) {
    const L = o.ly;
    return {
      pd: S.paddocks.filter(p => !p.hide && lOn(p) && sizeOk(p) && (p.kind === 'e' ? L.e : L.p)),
      te: L.t ? arr('terras').filter(t => !t.hide && lOn(t)) : [],
      re: L.r ? arr('restr').filter(r => !r.hide && lOn(r)) : [],
      pt: S.points.filter(p => !p.hide && lOn(p) && S.fm[p.type] !== false && (isAsp(p) ? L.a : L.m)),
      li: L.l ? S.lines.filter(l => lOn(l)) : [],
      op: L.o ? S.ops.filter(x => !x.hide && S.filt[x.type] !== false && x.track && x.track.length > 1) : [],
      rt: L.rt ? arr('routes').filter(r => !r.hide && r.c && r.c.length > 1) : [],
      me: L.me ? arr('meas').filter(x => !x.hide && x.p && x.p.length > 1) : []
    };
  }

  /* ---------- enquadramento ---------- */
  let VB = null; // caixa da tela no momento em que a impressão foi aberta
  const box = cs => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; cs.forEach(q => { const p = wp(q[0], q[1], 0); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); return isFinite(x0) ? [x0, y0, x1, y1] : null; };
  function target(o) {
    if (o.fr === 'all') {
      const I = items(o), c = [];
      I.pd.forEach(p => c.push(...p.c)); I.te.forEach(t => c.push(...t.c)); I.re.forEach(r => c.push(...r.c)); I.li.forEach(l => c.push(...l.c));
      I.pt.forEach(p => c.push([p.lng, p.lat])); I.me.forEach(x => c.push(...x.p));
      if (!c.length) { I.op.forEach(x => c.push(...x.track)); I.rt.forEach(r => c.push(...r.c)); }
      const b = box(c);
      if (b) { const pad = Math.max(b[2] - b[0], b[3] - b[1]) * .04 + 1e-7; return [b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]; }
    }
    return box([VB.a, VB.b]);
  }
  const inBox = (b, c) => c.some(q => { const p = wp(q[0], q[1], 0); return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3]; });
  function view(b, w, h) { // centro e zoom para a caixa b caber num mapa de w×h pixels
    const dx = Math.max(b[2] - b[0], 1e-9), dy = Math.max(b[3] - b[1], 1e-9);
    const z = Math.max(2, Math.min(22, Math.log2(Math.min(w / dx, h / dy))));
    const c = unp((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, 0);
    return { lng: c[0], lat: c[1], z };
  }

  /* ---------- desenho do mapa fora da tela ---------- */
  function withPrint(P, after) {
    const g = { W, H, dpr, V, bm, mode, draft, edit, HV, T, me, RT };
    const SK = ['paddocks', 'points', 'lines', 'ops', 'terras', 'restr', 'routes', 'meas', 'drones', 'lay', 'dimAll', 'clean', 'mq'], sv = {};
    SK.forEach(k => sv[k] = S[k]);
    const F = { lblOff: window.lblOff, pv2: window.ptVis2, dfn: window.drawFnV14, lab: typeof lab === 'function' ? lab : null, dm: typeof drawMeas === 'function' ? drawMeas : null, sd: typeof selDraw === 'function' ? selDraw : null, tile };
    const o = P.o, L = o.ly, B = o.lb;
    try {
      S.lay = Object.assign({}, sv.lay, { p: !!L.p, e: !!L.e, m: !!(L.m || L.a), l: !!L.l, o: !!L.o, r: !!L.r, me: !!L.me });
      S.paddocks = sv.paddocks.filter(p => p.kind === 'e' ? L.e : L.p).map(p => Object.assign({}, p, { hArea: p.hArea || !B.ha, sDim: false }));
      S.points = sv.points.filter(p => isAsp(p) ? L.a : L.m);
      S.lines = L.l ? sv.lines : []; S.ops = L.o ? sv.ops : []; S.terras = L.t ? (sv.terras || []) : []; S.restr = L.r ? (sv.restr || []) : [];
      S.routes = L.rt ? (sv.routes || []) : []; S.meas = L.me ? (sv.meas || []) : []; S.drones = L.dr ? (sv.drones || []) : [];
      S.dimAll = !!B.dim; S.clean = false; S.mq = 2;
      if (!B.n) window.lblOff = () => true;
      if (!B.ic) window.drawFnV14 = () => { };
      // no papel todo marcador sai com ícone (na tela, de longe, vira pontinho)
      if (F.pv2) window.ptVis2 = p => { const w = isAsp(p) ? 18 : 28; return { w, h: w * 1.3, label: !isAsp(p) }; };
      if (F.lab) lab = !B.n ? () => { } : (!B.ha ? (c, a, b) => F.lab(c, a, / ha$/.test(b || '') ? null : b) : F.lab);
      if (F.dm) drawMeas = () => { };
      if (F.sd) selDraw = () => { };
      if (P.col) tile = u => { const i = F.tile(u); P.col.add(i); return i; };
      W = P.w; H = P.h; dpr = P.dpr; V = { lng: P.v.lng, lat: P.v.lat, z: P.v.z }; bm = o.bm;
      mode = null; draft = []; edit = null; HV = null; T = null; RT = null; if (!L.gps) me = null;
      cv.width = Math.max(1, Math.round(W * dpr)); cv.height = Math.max(1, Math.round(H * dpr));
      window.PRN = 1;
      paint();
      return after ? after() : null;
    } finally {
      window.PRN = 0;
      SK.forEach(k => S[k] = sv[k]);
      window.lblOff = F.lblOff; window.ptVis2 = F.pv2; window.drawFnV14 = F.dfn;
      if (F.lab) lab = F.lab; if (F.dm) drawMeas = F.dm; if (F.sd) selDraw = F.sd; tile = F.tile;
      ({ W, H, dpr, V, bm, mode, draft, edit, HV, T, me, RT } = g);
      resize();
    }
  }
  const waitImgs = (set, ms) => new Promise(r => { const t0 = Date.now(); (function k() { const n = [...set].filter(i => !i.ok && !i.err).length; if (!n || Date.now() - t0 > ms) return r(n); setTimeout(k, 150); })(); });
  async function renderMap(P, job) {
    // 1ª passada pede os blocos de satélite; espera chegarem; repete até estar completo
    for (let i = 0; i < 4; i++) {
      P.col = new Set(); withPrint(P);
      const left = await waitImgs(P.col, i ? 6000 : 12000);
      if (job !== JOB) return null;
      if (!left && i > 0) break;
      await new Promise(r => setTimeout(r, 120)); // ícones em SVG terminam de carregar
    }
    P.col = null;
    return withPrint(P, () => { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); return c; });
  }

  /* ---------- legenda e lista ---------- */
  const IMG = {};
  const icon = (k, svg) => { let i = IMG[k]; if (!i) { i = IMG[k] = new Image(); i.onload = () => i.ok = 1; i.onerror = () => i.err = 1; i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/width="(\d+)" height="(\d+)"/, (_, w, h) => 'width="' + w * 4 + '" height="' + h * 4 + '"')); } return i; };
  function legend(o, b) {
    const I = items(o), E = [], inb = c => inBox(b, c);
    const tipos = {}; I.pt.filter(p => inb([[p.lng, p.lat]])).forEach(p => tipos[p.type] = 1);
    Object.keys(tipos).sort((x, y) => (MK_PRI[x] || 3) - (MK_PRI[y] || 3) || String((MK[x] || MK.outro)[2]).localeCompare((MK[y] || MK.outro)[2])).forEach(k => {
      const q = MK[k] || MK.outro; E.push({ t: 'ic', img: icon('b:' + k, glyphSvg(q[1], q[0], 'badge')), n: q[2] });
    });
    const te = {}; I.te.filter(t => inb(t.c)).forEach(t => te[t.tipo || 'outra'] = 1);
    Object.keys(te).forEach(k => E.push({ t: 'ar', col: terC[k] || terC.outra, dash: k !== 'propria', n: terN[k] || 'Terra' }));
    const ra = I.re.filter(r => inb(r.c));
    if (ra.some(r => !r.line)) E.push({ t: 'ar', col: '#ff3b30', dash: 1, n: 'Área restrita' });
    if (ra.some(r => r.line)) E.push({ t: 'ln', col: '#ff3b30', dash: 1, n: 'Linha restrita' });
    const li = I.li.filter(l => inb(l.c));
    if (li.some(l => l.kind !== 'fio')) E.push({ t: 'ln', col: '#2bb7ff', n: 'Tubulação' });
    if (li.some(l => l.kind === 'fio')) E.push({ t: 'ln', col: '#e0b800', n: 'Fiação' });
    const op = {}; I.op.filter(x => inb(x.track)).forEach(x => { if (!op[x.type]) op[x.type] = x.color || COR[x.type] || '#90a4ae'; });
    Object.keys(op).forEach(k => E.push({ t: 'ln', col: op[k], wd: 1.7, al: .75, n: NOME[k] || 'Serviço' }));
    if (I.rt.some(r => inb(r.c))) E.push({ t: 'ln', col: '#fc4c02', n: 'Percurso' });
    if (I.me.some(x => inb(x.p))) E.push({ t: 'ln', col: '#00b8d4', n: 'Medição' });
    if (o.ly.gps && me) E.push({ t: 'dot', col: S.meColor || '#2f80ff', n: 'Minha posição' });
    return E;
  }
  const byName = (a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR', { numeric: true });
  function areaRows(o, b) {
    const I = items(o), pq = I.pd.filter(p => p.kind !== 'e' && inBox(b, p.c)).sort(byName), te = I.te.filter(t => inBox(b, t.c)).sort(byName);
    const col = p => p.color && p.color !== '#ffffff' ? p.color : ((AREA[p.fn] || AREA.outro)[2]);
    const A = pq.map(p => pArea(p.c)), tot = A.reduce((s, a) => s + a, 0);
    return { pq: pq.map((p, i) => ({ n: p.name, a: A[i], c: col(p) })), tot, te: te.map(t => ({ n: (terN[t.tipo] || 'Terra') + ': ' + t.name, a: pArea(t.c), c: terC[t.tipo] || terC.outra })) };
  }

  /* ---------- montagem da folha (tudo em mm) ---------- */
  const MC = document.createElement('canvas').getContext('2d');
  const FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  const tw = (t, s, w) => { MC.font = (w || 400) + ' ' + s * 20 + 'px ' + FONT; return MC.measureText(t).width / 20; };
  const fit = (t, s, w, max) => { t = String(t ?? ''); if (tw(t, s, w) <= max) return t; while (t.length > 1 && tw(t + '…', s, w) > max) t = t.slice(0, -1); return t + '…'; };
  const LGI = (it) => 8.5 + tw(it.n, 2.7, 500) + 4.5;

  function layout(o) {
    const pp = PAPER[o.pp] || PAPER.A4, b = target(o), k = KMM[o.sz] || .25;
    let land = o.or === 'L' ? true : o.or === 'P' ? false : (b[2] - b[0]) >= (b[3] - b[1]);
    const pw = land ? pp[0] : pp[1], ph = land ? pp[1] : pp[0], M = 8, cw = pw - 2 * M, Ly = {};
    let top = M, bot = ph - M - 4.5; // rodapé: 1 linha de texto
    if (o.sh.hd) { Ly.hd = { y: M }; top += 13.5; }
    const E = o.sh.lg ? legend(o, b) : [];
    if (E.length) {
      let x = 0, rows = 1; E.forEach(it => { const w = LGI(it); if (x && x + w > cw) { rows++; x = 0; } x += w; });
      rows = Math.min(rows, 4); const h = 5 + rows * 5.2; bot -= h + 2; Ly.lg = { x: M, y: bot + 2, w: cw, h, E, rows };
    }
    const side = o.sh.ls && land, R = o.sh.ls ? areaRows(o, b) : null;
    if (R && !side) {
      const ncol = Math.max(1, Math.floor(cw / 62)), n = 2 + R.pq.length + (R.te.length ? R.te.length + 1 : 0);
      const rpc = Math.ceil(n / ncol), h = Math.min(4 + rpc * 4.3, (ph - 2 * M) * .3); bot -= h + 3; Ly.ls = { x: M, y: bot + 3, w: cw, h, ncol, R };
    }
    const mw = cw - (side ? 62 : 0), mh = bot - top;
    if (side) Ly.ls = { x: M + mw + 4, y: top, w: 58, h: mh, ncol: 1, R };
    Ly.map = { x: M, y: top, w: mw, h: mh };
    Ly.pw = pw; Ly.ph = ph; Ly.M = M; Ly.k = k; Ly.land = land;
    Ly.vw = mw / k; Ly.vh = mh / k; Ly.v = view(b, Ly.vw, Ly.vh);
    return Ly;
  }

  function compose(o, Ly, mapCv, u) {
    const c = document.createElement('canvas'); c.width = Math.round(Ly.pw * u); c.height = Math.round(Ly.ph * u);
    const g = c.getContext('2d'), U = v => v * u;
    const font = (s, w) => g.font = (w || 400) + ' ' + U(s) + 'px ' + FONT;
    const text = (t, x, y, s, w, col, al) => { font(s, w); g.fillStyle = col || '#14201a'; g.textAlign = al || 'left'; g.fillText(t, U(x), U(y)); };
    const INK = '#14201a', MUT = '#5d6b62', LN = '#c9d0c8';
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.textBaseline = 'alphabetic';
    const M = Ly.M, mp = Ly.map, d = new Date();
    const dataStr = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' });

    /* cabeçalho */
    if (Ly.hd) {
      const R = areaRows(o, target(o)), right = R.pq.length ? R.pq.length + (R.pq.length > 1 ? ' piquetes · ' : ' piquete · ') + ha(R.tot) : '';
      const rw = right ? tw(right, 3.1, 600) + 6 : 0;
      text(fit(o.title || 'Mapa', 5.6, 700, Ly.pw - 2 * M - rw), M, M + 5.6, 5.6, 700, INK);
      text(dataStr, M, M + 10.4, 3, 400, MUT);
      if (right) { text(right, Ly.pw - M, M + 5.2, 3.1, 600, INK, 'right'); }
      g.fillStyle = LN; g.fillRect(U(M), U(M + 12.4), U(Ly.pw - 2 * M), Math.max(1, U(.25)));
    }

    /* mapa */
    g.drawImage(mapCv, U(mp.x), U(mp.y), U(mp.w), U(mp.h));
    g.lineWidth = U(.35); g.strokeStyle = INK; g.strokeRect(U(mp.x), U(mp.y), U(mp.w), U(mp.h));
    const card = (x, y, w, h) => { g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.roundRect ? g.roundRect(U(x), U(y), U(w), U(h), U(1.2)) : g.rect(U(x), U(y), U(w), U(h)); g.fill(); };

    // escala (barra) — o mapa é sempre com o norte para cima
    const mPerMM = 156543.03392 * Math.cos(Ly.v.lat * Math.PI / 180) / 2 ** Ly.v.z / Ly.k;
    if (o.sh.sc) {
      const want = mPerMM * 28, NI = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 50000];
      const dm = NI.filter(x => x <= want * 1.25).pop() || NI[0], bl = dm / mPerMM, un = dm >= 1000 ? 'km' : 'm', f = v => un === 'km' ? fmt(v / 1000, v % 1000 ? 1 : 0) : fmt(v, 0);
      let den = mPerMM * 1000; const p10 = 10 ** Math.max(0, Math.floor(Math.log10(den)) - 1); den = Math.round(den / p10) * p10;
      const sub = 'Escala 1:' + fmt(den, 0) + ' em ' + o.pp + ' a 100%';
      const bw = Math.max(bl, tw(sub, 2.2, 500)) + 6, bx = mp.x + 3, by = mp.y + mp.h - 3 - 12.5;
      card(bx, by, bw, 12.5);
      const x0 = bx + 3, y0 = by + 6.2, seg = bl / 4;
      for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#fff' : INK; g.fillRect(U(x0 + i * seg), U(y0), U(seg), U(1.3)); }
      g.lineWidth = U(.2); g.strokeStyle = INK; g.strokeRect(U(x0), U(y0), U(bl), U(1.3));
      text('0', x0, y0 - 1.1, 2.4, 600, INK, 'center'); text(f(dm / 2), x0 + bl / 2, y0 - 1.1, 2.4, 600, INK, 'center'); text(f(dm) + ' ' + un, x0 + bl, y0 - 1.1, 2.4, 600, INK, 'center');
      text(sub, x0, y0 + 4.6, 2.2, 500, MUT);
    }
    // norte
    if (o.sh.nt) {
      const cx = mp.x + mp.w - 8, cy = mp.y + 8.5, r = 5.2;
      g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(U(cx), U(cy), U(r), 0, 7); g.fill();
      g.beginPath(); g.moveTo(U(cx), U(cy - 3.6)); g.lineTo(U(cx + 2), U(cy + 1.4)); g.lineTo(U(cx), U(cy + .3)); g.closePath(); g.fillStyle = INK; g.fill();
      g.beginPath(); g.moveTo(U(cx), U(cy - 3.6)); g.lineTo(U(cx - 2), U(cy + 1.4)); g.lineTo(U(cx), U(cy + .3)); g.closePath(); g.fillStyle = '#9aa59d'; g.fill();
      text('N', cx, cy + 4.3, 2.3, 800, INK, 'center');
    }
    // créditos da imagem (obrigatório pelos provedores)
    const att = o.bm === 'osm' ? '© colaboradores do OpenStreetMap' : 'Imagem: Esri World Imagery';
    { const w = tw(att, 1.9, 500) + 2.4; g.fillStyle = 'rgba(255,255,255,.8)'; g.fillRect(U(mp.x + mp.w - w), U(mp.y + mp.h - 3.2), U(w), U(3.2)); text(att, mp.x + mp.w - 1.2, mp.y + mp.h - .9, 1.9, 500, '#333', 'right'); }

    /* legenda */
    if (Ly.lg) {
      const L = Ly.lg; text('LEGENDA', L.x, L.y + 3, 2.3, 700, MUT);
      let x = L.x, row = 0;
      for (const it of L.E) {
        const w = LGI(it); if (x > L.x && x + w > L.x + L.w) { row++; x = L.x; } if (row >= L.rows) break;
        const y = L.y + 5 + row * 5.2, cy = y + 2.2;
        g.save();
        if (it.t === 'ic') { if (it.img.ok) g.drawImage(it.img, U(x + 1.3), U(cy - 2.2), U(4.4), U(4.4)); }
        else if (it.t === 'dot') { g.beginPath(); g.arc(U(x + 3.5), U(cy), U(1.5), 0, 7); g.fillStyle = it.col; g.fill(); g.lineWidth = U(.5); g.strokeStyle = '#fff'; g.stroke(); }
        else if (it.t === 'ar') { g.globalAlpha = .22; g.fillStyle = it.col; g.fillRect(U(x), U(cy - 1.8), U(7), U(3.6)); g.globalAlpha = 1; g.lineWidth = U(.45); g.strokeStyle = it.col; if (it.dash) g.setLineDash([U(1.2), U(.8)]); g.strokeRect(U(x), U(cy - 1.8), U(7), U(3.6)); }
        else { g.globalAlpha = it.al || 1; g.lineCap = 'round'; g.lineWidth = U(it.wd || .8); g.strokeStyle = it.col; if (it.dash) g.setLineDash([U(1.4), U(1)]); g.beginPath(); g.moveTo(U(x + .5), U(cy)); g.lineTo(U(x + 6.5), U(cy)); g.stroke(); }
        g.restore();
        text(it.n, x + 8.5, cy + 1, 2.7, 500, INK);
        x += w;
      }
    }

    /* lista de áreas */
    if (Ly.ls) {
      const L = Ly.ls, R = L.R, RH = 4.3, rpc = Math.max(1, Math.floor((L.h - 4) / RH)), cap = rpc * L.ncol;
      let rows = [{ k: 'h', n: 'PIQUETES' }, ...R.pq.map(r => ({ k: 'r', ...r }))];
      if (!R.pq.length) rows.push({ k: 'x', n: 'Nenhum piquete nesta área' }); else rows.push({ k: 't', n: 'Total', a: R.tot });
      if (R.te.length) rows.push({ k: 'h', n: 'TERRAS' }, ...R.te.map(r => ({ k: 'r', ...r })));
      if (rows.length > cap) { // não cabe: corta piquetes e avisa quantos ficaram de fora
        rows = rows.filter(r => r.k !== 'h' || r.n === 'PIQUETES').slice(0, 1 + R.pq.length + 1).filter(r => r.n !== 'TERRAS');
        const keep = Math.max(0, cap - 3), out = R.pq.length - keep;
        rows = [rows[0], ...R.pq.slice(0, keep).map(r => ({ k: 'r', ...r })), { k: 'x', n: '… e mais ' + out + (out > 1 ? ' piquetes' : ' piquete') }, { k: 't', n: 'Total (' + R.pq.length + ')', a: R.tot }];
      }
      const colW = (L.w - (L.ncol - 1) * 4) / L.ncol;
      if (Ly.land) { g.fillStyle = LN; g.fillRect(U(L.x - 2), U(L.y), Math.max(1, U(.25)), U(L.h)); }
      rows.forEach((r, i) => {
        const ci = Math.floor(i / rpc), x = L.x + ci * (colW + 4), y = L.y + 3.2 + (i % rpc) * RH;
        if (ci >= L.ncol) return;
        if (r.k === 'h') return text(r.n, x, y, 2.3, 700, MUT);
        if (r.k === 'x') return text(r.n, x, y, 2.6, 500, MUT);
        const as = ha(r.a), aw = tw(as, 2.7, r.k === 't' ? 700 : 500);
        if (r.k === 't') { g.fillStyle = LN; g.fillRect(U(x), U(y - 3.1), U(colW), Math.max(1, U(.2))); }
        else { g.fillStyle = r.c; g.fillRect(U(x), U(y - 2.2), U(2.4), U(2.4)); }
        const nx = r.k === 't' ? x : x + 3.6;
        text(fit(r.n, 2.7, r.k === 't' ? 700 : 500, colW - (nx - x) - aw - 2), nx, y, 2.7, r.k === 't' ? 700 : 500, INK);
        text(as, x + colW, y, 2.7, r.k === 't' ? 700 : 500, INK, 'right');
      });
    }

    /* rodapé */
    const fy = Ly.ph - M;
    text('Centro: ' + Ly.v.lat.toFixed(5) + ', ' + Ly.v.lng.toFixed(5) + ' · a imagem de satélite pode estar desatualizada', M, fy, 2.2, 400, MUT);
    text('Gleba · ' + d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), Ly.pw - M, fy, 2.2, 500, MUT, 'right');
    return c;
  }

  async function build(o, u, job) {
    const Ly = layout(o);
    const mapCv = await renderMap({ o, w: Ly.vw, h: Ly.vh, dpr: u * Ly.k, v: Ly.v }, job);
    if (!mapCv) return null;
    if (Ly.lg) await waitImgs(new Set(Ly.lg.E.filter(i => i.img).map(i => i.img)), 2000);
    const page = compose(o, Ly, mapCv, u);
    mapCv.width = mapCv.height = 0; // libera memória (iPhone)
    return { page, Ly };
  }
  // resolução final: até ~254 dpi, sem passar de ~11 milhões de pixels (limite seguro do Safari)
  const uFinal = Ly => Math.min(10, Math.sqrt(11e6 / (Ly.pw * Ly.ph)));
  const uPrev = () => { const pp = PAPER[O.pp] || PAPER.A4; return Math.min(3, 760 / pp[0]); };

  /* ---------- diálogo ---------- */
  let JOB = 0, pvT = null, H0 = null;
  const seg = (k, opts) => '<div class="pseg" data-k="' + k + '">' + opts.map(([v, t]) => '<button type="button" data-v="' + v + '">' + t + '</button>').join('') + '</div>';
  function dlgHtml() {
    const h = H0;
    const chips = (g, L) => '<div class="chips pch" data-g="' + g + '">' + L.map(([k, t]) => '<div class="chip" data-c="' + k + '">' + t + '</div>').join('') + '</div>';
    return '<form method="dialog" id="prF">' +
      '<div class="ih"><div><b>Imprimir mapa</b><small>Só o mapa, numa folha montada para papel</small></div><button type="button" class="x" id="prX">✕</button></div>' +
      '<div id="prPv"><canvas id="prCv" width="10" height="7"></canvas><span id="prSt">Gerando a prévia…</span></div>' +
      '<h4>Área impressa</h4>' + seg('fr', [['view', 'Como está na tela'], ['all', 'Todos os itens']]) +
      '<h4>Folha</h4><div class="prow">' + seg('pp', [['A4', 'A4'], ['A3', 'A3']]) + seg('or', [['auto', 'Automática'], ['L', 'Deitada'], ['P', 'Em pé']]) + '</div>' +
      '<h4>Fundo</h4>' + seg('bm', [['sat', 'Satélite'], ['hyb', 'Híbrido'], ['osm', 'Mapa']]) +
      '<h4>Mostrar no mapa</h4>' + chips('ly', LAYS.filter(x => h[x[0]])) +
      '<h4>Rótulos</h4>' + chips('lb', LABS) +
      '<div class="prow2"><span>Texto e ícones</span>' + seg('sz', [['p', 'Pequeno'], ['m', 'Médio'], ['g', 'Grande']]) + '</div>' +
      '<h4>Na folha</h4>' + chips('sh', SHS) +
      '<div id="prTw"><label>Título</label><input id="prTitle" maxlength="80" autocomplete="off"></div>' +
      '<div class="ghint">Camadas, grupos, filtros e itens ocultos no mapa também ficam fora da impressão.</div>' +
      '<div class="prBt"><button type="button" class="btn" id="prPng">⬇ Salvar imagem</button><button type="button" class="btn pri" id="prGo">🖨 Imprimir / PDF</button></div>' +
      '</form>';
  }
  function sync() {
    const d = $('prtDlg');
    d.querySelectorAll('.pseg').forEach(s => s.querySelectorAll('button').forEach(b => b.classList.toggle('on', O[s.dataset.k] === b.dataset.v)));
    d.querySelectorAll('.pch').forEach(c => c.querySelectorAll('.chip').forEach(x => x.classList.toggle('off', !O[c.dataset.g][x.dataset.c])));
    $('prTw').style.display = O.sh.hd ? '' : 'none';
    if (document.activeElement !== $('prTitle')) $('prTitle').value = O.title;
  }
  function busy(t) { $('prSt').textContent = t || ''; $('prSt').style.display = t ? '' : 'none'; $('prPv').classList.toggle('busy', !!t); }
  function preview(delay) {
    clearTimeout(pvT); const job = ++JOB; busy('Gerando a prévia…');
    pvT = setTimeout(async () => {
      try {
        const r = await build(O, uPrev(), job); if (!r || job !== JOB) return;
        const pv = $('prCv'); pv.width = r.page.width; pv.height = r.page.height; pv.getContext('2d').drawImage(r.page, 0, 0); r.page.width = 0;
        busy('');
      } catch (e) { console.error(e); if (job === JOB) busy('Não consegui gerar a prévia.'); }
    }, delay ?? 250);
  }
  function change() { keep(); sync(); preview(); }

  function openDlg() {
    if (typeof mode !== 'undefined' && mode && mode !== 'sel') return toast('Termine ou cancele o desenho antes de imprimir.');
    VB = { a: ll(0, 0), b: ll(W, H) }; H0 = has();
    let d = $('prtDlg');
    if (!d) { d = document.createElement('dialog'); d.id = 'prtDlg'; d.className = 'bsheet'; document.body.appendChild(d); }
    d.innerHTML = dlgHtml(); bind(d); sync();
    d.showModal(); preview(0);
  }
  function bind(d) {
    d.addEventListener('close', () => { JOB++; clearTimeout(pvT); });
    d.addEventListener('click', e => {
      if (e.target === d) return d.close();
      const b = e.target.closest('.pseg button');
      if (b) { O[b.parentNode.dataset.k] = b.dataset.v; return change(); }
      const c = e.target.closest('.pch .chip');
      if (c) { const g = c.parentNode.dataset.g; O[g][c.dataset.c] = O[g][c.dataset.c] ? 0 : 1; return change(); }
    });
    $('prX').onclick = () => d.close();
    $('prTitle').oninput = e => { O.title = e.target.value; keep(); preview(600); };
    $('prGo').onclick = () => final('print');
    $('prPng').onclick = () => final('png');
  }

  /* ---------- saída: imprimir / salvar ---------- */
  async function final(kind) {
    const btns = [$('prGo'), $('prPng')]; btns.forEach(b => b.disabled = true);
    const job = ++JOB; clearTimeout(pvT); busy(kind === 'print' ? 'Preparando a impressão em alta resolução…' : 'Preparando a imagem em alta resolução…');
    try {
      const Ly = layout(O), r = await build(O, uFinal(Ly), job);
      if (!r || job !== JOB) return;
      if (kind === 'png') await savePng(r.page); else await doPrint(r.page, r.Ly);
      busy('');
    } catch (e) { console.error(e); busy(''); toast('Não consegui gerar a folha. Tente o tamanho A4 ou menos itens.'); }
    finally { btns.forEach(b => b.disabled = false); }
  }
  const blobOf = c => new Promise(ok => { try { c.toBlob(b => ok(b), 'image/png'); } catch (e) { ok(null); } });
  const fname = () => 'Gleba-mapa-' + new Date().toISOString().slice(0, 10) + '.png';
  async function savePng(c) {
    const b = await blobOf(c); c.width = 0;
    if (!b) return toast('O servidor do mapa bloqueou salvar a imagem. Use Imprimir / PDF.');
    const f = new File([b], fname(), { type: 'image/png' });
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'Mapa — Gleba' }); return; } }
    catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fname(); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000); toast('Imagem salva.');
  }
  let PRT = null;
  function cleanup() {
    document.body.classList.remove('prt');
    if (PRT) { const p = $('prt'); if (p) p.innerHTML = ''; if (PRT.url) URL.revokeObjectURL(PRT.url); if (PRT.c) PRT.c.width = 0; PRT = null; }
    const st = $('prtPage'); if (st) st.remove();
  }
  async function doPrint(c, Ly) {
    cleanup();
    let p = $('prt'); if (!p) { p = document.createElement('div'); p.id = 'prt'; document.body.appendChild(p); }
    const b = await blobOf(c); PRT = {};
    if (b) { PRT.url = URL.createObjectURL(b); const im = new Image(); im.src = PRT.url; await im.decode().catch(() => 0); p.appendChild(im); c.width = 0; }
    else { PRT.c = c; p.appendChild(c); } // imagem "protegida" pelo servidor: imprime o próprio canvas
    document.head.insertAdjacentHTML('beforeend', '<style id="prtPage">@page{size:' + (O.pp || 'A4') + ' ' + (Ly.land ? 'landscape' : 'portrait') + ';margin:0}</style>');
    document.body.classList.add('prt');
    setTimeout(() => window.print(), 60);
  }
  addEventListener('afterprint', () => setTimeout(cleanup, 300));

  /* ---------- liga ---------- */
  function hook() { const b = $('bPrint'); if (b) b.onclick = openDlg; }
  hook();
  // Ctrl/⌘+P no computador abre esta impressão (e não a da página inteira)
  document.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); if (!$('prtDlg') || !$('prtDlg').open) openDlg(); } });
  window.GPRN = { open: openDlg, build: (o, u) => build(o, u, ++JOB), layout, opts: () => O };

  css(`
#prt{display:none}
@media print{
 body.prt>*:not(#prt){display:none!important}
 html,body.prt{height:auto!important;background:#fff!important;overflow:visible!important}
 body.prt #prt{display:block}
 body.prt #prt img,body.prt #prt canvas{display:block;width:100%;height:auto;max-height:100vh;object-fit:contain;margin:0 auto;break-inside:avoid;page-break-inside:avoid}
}
#prtDlg{padding-bottom:0}
#prtDlg h4{margin:12px 0 6px}
#prPv{position:relative;display:flex;align-items:center;justify-content:center;background:var(--bg);border:1px solid var(--ln);border-radius:12px;padding:10px;min-height:150px}
#prCv{display:block;max-width:100%;max-height:36vh;width:auto;height:auto;background:#fff;box-shadow:0 1px 6px #0003;border-radius:2px;transition:opacity .2s}
#prPv.busy #prCv{opacity:.35}
#prSt{position:absolute;inset:auto 0 auto 0;text-align:center;font-weight:600;font-size:13px;color:var(--ink)}
.pseg{display:flex;background:var(--bg);border:1px solid var(--ln);border-radius:10px;padding:3px;gap:3px;margin-bottom:6px}
.pseg button{flex:1;border:0;background:none;padding:8px 4px;border-radius:8px;font-weight:600;color:var(--mut);font-size:13px;white-space:nowrap}
.pseg button.on{background:var(--pn);color:var(--ink);box-shadow:0 1px 3px #0003}
.prow{display:flex;gap:8px}.prow .pseg:first-child{flex:0 0 34%}.prow .pseg:last-child{flex:1}
.prow2{display:flex;align-items:center;gap:10px;margin-top:2px}.prow2>span{font-size:12px;color:var(--mut);flex:none}.prow2 .pseg{flex:1;margin:0}
#prtDlg .pch{margin-bottom:6px}#prtDlg .chip{user-select:none;-webkit-user-select:none;font-size:13px}
#prtDlg .chip:not(.off)::before{content:'✓';font-weight:800;color:var(--ac)}
#prTw{margin:4px 0 8px}
.prBt{position:sticky;bottom:0;display:flex;gap:8px;background:var(--pn);padding:10px 0 calc(12px + env(safe-area-inset-bottom,0px));margin-top:8px;border-top:1px solid var(--ln)}
.prBt .btn{flex:1;padding:13px 8px}.prBt .btn.pri{flex:1.4}
`);
})();
