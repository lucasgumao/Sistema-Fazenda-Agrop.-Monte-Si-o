/* =====================================================================
   Gleba v14
   - backups automáticos e proteção contra perda de dados
   - GPS único e filtrado (menos pedidos de permissão, sem saltos ao voltar do segundo plano)
   - gravação do trator com trechos separados, pausa, área efetiva x total
   - trajeto mais escuro onde o implemento passou mais de uma vez, cor personalizável
   - implementos salvos com medidas
   - replay da atividade (play / pause / stop) com estatísticas
   - marcadores com ícones vetoriais e escolha do tipo ao criar
   - ícone de "minha posição" personalizável
   - nova organização das ferramentas
   - medições salvas
   Este arquivo roda depois do script principal do index.html e usa as funções dele.
   ===================================================================== */
(function () {
  if (typeof S === 'undefined') return;

  /* ---------------- utilidades ---------------- */
  const css = t => document.head.insertAdjacentHTML('beforeend', '<style>' + t + '</style>');
  const qa = (s, r) => [...(r || document).querySelectorAll(s)];
  const nItems = o => ['paddocks', 'points', 'lines', 'restr', 'terras', 'ops', 'routes', 'gastos', 'meas', 'coords'].reduce((a, k) => a + ((o && o[k]) || []).length, 0);
  const n2 = v => parseFloat(String(v == null ? '' : v).replace(',', '.'));
  function fmtDur(ms) { const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); }
  function bearing(a, b) { const q = LOC(a[0], a[1])(b[0], b[1]); return (Math.atan2(q[0], q[1]) * 180 / Math.PI + 360) % 360; }

  const _ns = ns;
  ns = function () { _ns(); S.meas = S.meas || []; S.impls = S.impls || []; };
  ns();

  /* =========================================================
     1. PROTEÇÃO DOS DADOS: backups automáticos
     ========================================================= */
  const BK_MAX = 12;
  let lastBk = 0;
  window._lastN = null;
  // chamada pelo save() do index.html antes de gravar. Guarda o estado ANTERIOR quando:
  // passaram 10 min desde o último backup, ou a quantidade de itens caiu muito de uma vez.
  window.gBackup = function (J) {
    const prev = window._lastJ, a = window._lastN, b = nItems(S);
    window._lastJ = J; window._lastN = b;
    if (!prev) return Promise.resolve();
    const drop = a != null && a >= 5 && b < a * 0.6, now = Date.now();
    if (!drop && now - lastBk < 10 * 60e3) return Promise.resolve();
    lastBk = now;
    return kv('readwrite', s => s.put(prev, 'bk:' + now)).then(pruneBk);
  };
  function bkKeys() { return kv('readonly', s => s.getAllKeys()).then(ks => (ks || []).filter(k => String(k).startsWith('bk:')).sort()); }
  function pruneBk() { return bkKeys().then(ks => Promise.all(ks.slice(0, Math.max(0, ks.length - BK_MAX)).map(k => kv('readwrite', s => s.delete(k))))).catch(() => 0); }
  async function bkRestore() {
    let ks = [];
    try { ks = (await bkKeys()).reverse(); } catch (e) { return toast('Não consegui ler os backups.'); }
    if (!ks.length) return toast('Ainda não há backups automáticos. Eles são criados enquanto você usa o app.');
    const opts = [];
    for (const k of ks) {
      let n = '?';
      try { n = nItems(JSON.parse(await kv('readonly', s => s.get(k)))); } catch (e) { }
      opts.push([k, new Date(+k.slice(3)).toLocaleString('pt-BR') + ' · ' + n + ' itens']);
    }
    const r = await ask('Restaurar backup automático', [{ k: 'k', l: 'Escolha o momento (agora: ' + nItems(S) + ' itens)', s: opts }], 'Restaurar');
    if (!r || !confirm('Substituir os dados atuais por este backup? O estado atual também fica guardado como backup.')) return;
    try {
      const j = await kv('readonly', s => s.get(r.k));
      await kv('readwrite', s => s.put(JSON.stringify(S), 'bk:' + Date.now()));
      S = JSON.parse(j); ns(); save(); render(); fit(); toast('Backup restaurado.');
    } catch (e) { toast('Não consegui restaurar esse backup.'); }
  }
  function onLoaded() {
    ns();
    window._lastN = nItems(S);
    // um backup do estado carregado, no máximo a cada 12 h
    bkKeys().then(ks => {
      const last = ks.length ? +ks[ks.length - 1].slice(3) : 0;
      if (window._lastJ && Date.now() - last > 12 * 36e5) return kv('readwrite', s => s.put(window._lastJ, 'bk:' + Date.now())).then(pruneBk);
    }).catch(() => 0);
    recRecover();
    gpsAuto();
    render();
  }

  /* =========================================================
     2. GPS: um só "ouvinte", filtrado
     ========================================================= */
  GPS.resumeAt = Date.now();
  gpsFix = function (p) {
    const c = p.coords, now = Date.now(), t = p.timestamp || now, acc = c.accuracy > 0 ? c.accuracy : 99;
    if (now - t > 10000) return;                       // posição antiga (cache do aparelho)
    if (GPS.resumeAt && t < GPS.resumeAt - 500) return; // gerada antes de voltar ao app
    GPS.accRaw = acc;
    const fresh = !GPS.kf || now - GPS.resumeAt < 15000, lim = fresh ? Math.min(MAXA, 25) : MAXA;
    if (acc > lim) { GPS.warn = fresh ? 'aguardando sinal bom de GPS' : 'sinal fraco, aguardando'; liveUpd(); return; }
    GPS.warn = '';
    const raw = [c.longitude, c.latitude];
    let k = GPS.kf;
    if (k) {
      const dt = Math.max(.3, (t - k.t) / 1000);
      if (dist([k.lng, k.lat], raw) > acc * 2.5 + 14 * dt + 25) { if (++GPS.jump < 4) { liveUpd(); return; } k = GPS.kf = null; }
      else GPS.jump = 0;
    }
    if (!k) { k = GPS.kf = { lng: raw[0], lat: raw[1], v: acc * acc, t }; GPS.jump = 0; }
    else { const dt = Math.max(.3, (t - k.t) / 1000); k.v += dt * 9; const g = k.v / (k.v + acc * acc); k.lng += g * (raw[0] - k.lng); k.lat += g * (raw[1] - k.lat); k.v *= 1 - g; k.t = t; }
    let spd = c.speed, hdg = c.heading;
    const pv = GPS.pv, dpv = pv ? dist([pv.lng, pv.lat], raw) : 0;
    if ((spd == null || isNaN(spd)) && pv) { const dt = (t - pv.t) / 1000; spd = dt > .5 ? dpv / dt : null; }
    if ((hdg == null || isNaN(hdg) || hdg < 0) && pv && dpv > 3) hdg = bearing([pv.lng, pv.lat], raw);
    if (!pv || dpv > 3 || t - pv.t > 5000) GPS.pv = { lng: raw[0], lat: raw[1], t };
    if (hdg != null && !isNaN(hdg) && spd > .8) GPS.lastH = hdg;
    me = { lng: k.lng, lat: k.lat, acc: Math.max(3, Math.min(acc, Math.sqrt(k.v))), spd, hdg, alt: c.altitude, t, rawAcc: acc };
    GPS.me = me;
    GPS.subs.slice().forEach(f => { try { f(me, raw, c, t); } catch (e) { console.error(e); } });
    if (GPS.first) { GPS.first = 0; if (!GPS.quiet) centerMe(); }
    else if (GPS.fol && !P.size) { V.lng = me.lng; V.lat = me.lat; }
    liveUpd(); draw();
  };
  gpsStart = function (quiet) {
    if (GPS.id != null) { if (!quiet && me) centerMe(); return; }
    if (!navigator.geolocation) return toast('GPS indisponível.');
    GPS.first = 1; GPS.quiet = !!quiet; GPS.kf = null; GPS.resumeAt = Date.now();
    GPS.id = navigator.geolocation.watchPosition(gpsFix, e => {
      GPS.warn = e.code === 1 ? 'permissão negada' : 'sem sinal';
      if (e.code === 1) { gpsStopNow(); permHelp(); } liveUpd();
    }, { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
    if (!GPS._min) { $('live').classList.add('min'); GPS._min = 1; }
    liveUpd();
  };
  function gpsStopNow() { if (GPS.id != null) navigator.geolocation.clearWatch(GPS.id); GPS.id = null; GPS.kf = null; GPS.fol = false; liveUpd(); draw(); }
  const _gstop = gpsStop;
  gpsStop = function () { if (T && T.mode === 'gps') return toast('Finalize o serviço do trator antes de desligar o GPS.'); return _gstop(); };
  $('lvOff').onclick = () => gpsStop();
  function idleStop() {
    clearTimeout(GPS.idleT);
    GPS.idleT = setTimeout(() => { if (!GPS.fol && !WK && !RT && !T && !S.gpsKeep && GPS.id != null) { navigator.geolocation.clearWatch(GPS.id); GPS.id = null; GPS.kf = null; liveUpd(); } }, 120000);
  }
  // uma posição, reaproveitando o GPS que já está ligado (evita novo pedido de permissão)
  function gpsOnce(maxAcc, timeout) {
    maxAcc = maxAcc || 25; timeout = timeout || 25000;
    return new Promise(res => {
      if (me && me.t && Date.now() - me.t < 4000 && (me.rawAcc || me.acc) <= maxAcc) return res(me);
      const started = GPS.id == null; if (started) gpsStart(true);
      let best = null, done = false;
      const fin = m => { if (done) return; done = true; clearTimeout(to); GPS.subs = GPS.subs.filter(x => x !== f); if (started) idleStop(); res(m || null); };
      const f = (m, raw, c) => { if (!best || c.accuracy < best.rawAcc) best = Object.assign({}, m); if (c.accuracy <= maxAcc) fin(m); };
      const to = setTimeout(() => fin(best), timeout);
      GPS.subs.push(f);
    });
  }
  getGps = function () {
    toast('Buscando sua posição...');
    return gpsOnce(20, 25000).then(m => {
      if (!m) { toast('Não consegui o GPS. Permita a localização.'); return null; }
      const a = m.rawAcc || m.acc; toast('Posição obtida. Precisão ±' + Math.round(a) + ' m' + (a > 15 ? ' (baixa: espere parado mais um pouco)' : ''));
      return [m.lng, m.lat, a];
    });
  };
  locate = function () { if (me && GPS.id != null) return centerMe(); gpsOnce(100, 15000).then(m => { if (m) { V.lng = m.lng; V.lat = m.lat; if (V.z < 15) V.z = 16.5; draw(); } }); };
  $('fGps').onclick = async () => { const g = await getGps(); if (!g || mode !== 'poly') return; draft.push([g[0], g[1]]); V.lng = g[0]; V.lat = g[1]; drawBar(); };
  // botões "Usar minha posição" dentro dos diálogos
  document.body.addEventListener('click', async e => {
    const b = e.target.closest('[data-gps]'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    const el = $('dlg').querySelector('[name=' + b.dataset.gps + ']'), g = await getGps(); if (!g || !el) return;
    const v = g[1].toFixed(6) + ', ' + g[0].toFixed(6);
    if (el.tagName === 'TEXTAREA') el.value += (el.value && !el.value.endsWith('\n') ? '\n' : '') + v + '\n'; else el.value = v;
  }, true);
  // liga sozinho, sem perguntar, se a permissão já foi dada
  function gpsAuto() {
    if (S.gpsAuto === false || !navigator.permissions || !navigator.permissions.query) return;
    navigator.permissions.query({ name: 'geolocation' }).then(r => { if (r.state === 'granted' && GPS.id == null) gpsStart(true); }).catch(() => 0);
  }
  function permHelp(force) {
    if (!force && S._permHelp && Date.now() - S._permHelp < 864e5) return; S._permHelp = Date.now(); save();
    vdlg('<h2>Parar de pedir a localização</h2><p>O iPhone pergunta de novo quando a permissão do site está como “Perguntar”. Para liberar de vez:</p><ol style="padding-left:18px;line-height:1.5"><li><b>Ajustes › Privacidade e Segurança › Serviços de Localização</b>: ligado.</li><li>Na mesma tela, <b>Sites do Safari</b> › “Durante o uso” e ligue <b>Localização Precisa</b>.</li><li><b>Ajustes › Apps › Safari › Localização</b> › <b>Permitir</b>.</li><li>Abra o Gleba pelo <b>ícone na Tela de Início</b> (no Safari: Compartilhar › Adicionar à Tela de Início). O app instalado guarda a permissão melhor que a aba do navegador.</li></ol><div class="row"><button type="button" class="btn pri" data-x>Entendi</button></div>', (d, done) => d.querySelector('[data-x]').onclick = () => done(1));
  }

  /* volta do segundo plano: o iPhone para o GPS de sites com a tela apagada */
  let hidAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hidAt = Date.now(); recSave(); return; }
    GPS.resumeAt = Date.now(); GPS.kf = null; GPS.pv = null;
    if (T) { T.gap = true; T.cand = null; }
    if (T || RT) wake(true);
    if (T && T.mode === 'gps' && hidAt && Date.now() - hidAt > 5000) {
      T.lost = (T.lost || 0) + (Date.now() - hidAt);
      toast('O iPhone pausou o GPS enquanto o Gleba estava em segundo plano. A gravação continua daqui, sem ligar o trecho perdido.');
    }
  });
  addEventListener('pagehide', recSave);
  function wake(on) {
    try {
      if (on) { if (navigator.wakeLock && !(GPS.wl14 && !GPS.wl14.released)) navigator.wakeLock.request('screen').then(l => GPS.wl14 = l).catch(() => { }); }
      else if (!T && !RT && GPS.wl14) { GPS.wl14.release(); GPS.wl14 = null; }
    } catch (e) { }
  }
  const _rts = rtStart; rtStart = function () { _rts(); if (RT) wake(true); };
  const _rtd = rtDrop; rtDrop = function () { _rtd(); wake(false); };
  if ($('bRtB')) $('bRtB').onclick = () => rtStart();

  /* =========================================================
     3. GRAVAÇÃO DO TRATOR
     ========================================================= */
  const REC_KEY = 'gleba_rec14';
  function recSave() {
    if (!T || T.pts.length < 2) return;
    try { localStorage.setItem(REC_KEY, JSON.stringify({ type: T.type, impl: T.impl, implId: T.implId, width: T.width, oper: T.oper, color: T.color, rows: T.rows, pts: T.pts, seg: T.seg, t0: T.t0, dist: T.dist, pausedMs: T.pausedMs, mode: T.mode, last: Date.now() })); } catch (e) { }
  }
  async function recRecover() {
    let r = null; try { r = JSON.parse(localStorage.getItem(REC_KEY) || 'null'); } catch (e) { }
    if (!r || !r.pts || r.pts.length < 2 || T) return;
    const min = Math.round((Date.now() - (r.last || Date.now())) / 60000);
    const c = await pickArea('Gravação interrompida: ' + (NOME[r.type] || r.type) + ', ' + r.pts.length + ' pontos (há ' + min + ' min)', [['cont', '▶ Continuar gravando'], ['save', '💾 Salvar como está'], ['del', '🗑 Descartar']]);
    if (c === 'save') { const o = saveOp14(Object.assign({ fim: r.last }, r)); toast('Serviço salvo: ' + ha(o.area)); render(); }
    if (c === 'cont') { T = Object.assign({ area: 0, areaT: (r.dist || 0) * r.width, gap: true, cand: null, pause: false, maxAcc: +(S.trkAcc || 15) }, r); T.pausedMs = (r.pausedMs || 0) + (Date.now() - (r.last || Date.now())); T.ow = { track: T.pts, seg: T.seg, width: T.width, color: T.color, type: T.type }; T.area = coverSeg(T.pts, T.seg, T.width, 900).areaU; beginRec(r.mode || 'gps'); }
    if (c) try { localStorage.removeItem(REC_KEY); } catch (e) { }
  }

  // HUD da gravação
  $('hud').innerHTML = '<div class="rec"><span id="hTipo">Gravando</span><span class="hb"><button id="hMin" title="Minimizar">–</button><button id="hPz">Pausar</button><button id="hBlk" title="Tela preta para economizar bateria">🌙</button><button id="bStop">Finalizar</button></span></div>' +
    '<div class="g"><div><b id="hArea">0,00</b><small>ha efetivos</small></div><div><b id="hAreaT">0,00</b><small>ha total</small></div><div><b id="hSpd">0</b><small>km/h</small></div><div><b id="hTime">00:00</b><small id="hAcc">tempo</small></div></div><div id="hWarn"></div><span id="hRate" hidden></span>';
  $('hMin').onclick = () => $('hud').classList.toggle('min');
  $('bStop').onclick = () => stopTrack(false);
  $('hPz').onclick = () => {
    if (!T) return;
    if (T.pause) { T.pausedMs += Date.now() - T.pauseAt; T.pause = false; T.gap = true; T.cand = null; $('hPz').textContent = 'Pausar'; }
    else { T.pause = true; T.pauseAt = Date.now(); $('hPz').textContent = 'Retomar'; }
    hudSet();
  };
  $('hBlk').onclick = blackOn;
  function hudSet() {
    if (!T) return;
    $('hArea').textContent = fmt(T.area / 1e4); $('hAreaT').textContent = fmt(T.areaT / 1e4);
    $('hSpd').textContent = T.mode === 'gps' && me && me.spd != null && !T.pause ? fmt(me.spd * 3.6, 1) : '0';
    $('hAcc').textContent = T.mode === 'gps' && GPS.accRaw != null ? 'tempo · ±' + Math.round(GPS.accRaw) + ' m' : 'tempo';
    $('hWarn').textContent = T.pause ? '⏸ Pausado' : (T.warn || '');
    blackUpd();
  }
  tick = function () { if (!T) return; const el = (T.pause ? T.pauseAt : Date.now()) - T.t0 - T.pausedMs; $('hTime').textContent = fmtDur(el); hudSet(); };

  startTrack = function (m) {
    const w = n2($('wid').value);
    if (!(w > 0)) return toast('Informe a largura útil.');
    if (RT) return toast('Finalize o percurso antes.');
    cancelDraw();
    const ty = $('opType').value;
    T = { rows: window.G17rows ? G17rows() : null, type: ty, impl: $('impl').value, implId: $('implSel') ? $('implSel').value : '', width: w, oper: $('oper').value, color: $('opCol') ? $('opCol').value : COR[ty], pts: [], seg: [0], t0: Date.now(), area: 0, areaT: 0, dist: 0, mode: m, gap: false, cand: null, pause: false, pausedMs: 0, maxAcc: +(S.trkAcc || 15) };
    T.ow = { track: T.pts, seg: T.seg, width: T.width, color: T.color, type: T.type };
    beginRec(m);
  };
  function beginRec(m) {
    mode = m;
    $('hTipo').textContent = '● ' + (NOME[T.type] || T.type) + (m === 'manual' ? ' (toques)' : '');
    $('hPz').textContent = 'Pausar'; $('hPz').style.display = m === 'gps' ? '' : 'none'; $('hBlk').style.display = m === 'gps' ? '' : 'none';
    $('hud').classList.add('on'); T.iv = setInterval(tick, 1000); tick();
    if (m === 'gps') { gpsStart(true); GPS.fol = true; wake(true); T.f = trkFix; GPS.subs.push(T.f); if (me) centerMe(); toast('Gravando. Deixe a tela ligada: o iPhone não libera o GPS de sites com a tela apagada.'); }
    else toast('Toque no mapa ao longo do trajeto.');
    liveUpd(); draw();
  }
  // cada posição só entra depois que a seguinte confirma (descarta pulos isolados, ex.: posição do Wi-Fi da casa)
  function trkFix(m, raw, c, t) {
    if (!T || T.pause) return;
    const acc = c.accuracy;
    if (acc > T.maxAcc) { T.warn = 'Aguardando GPS ≤ ' + T.maxAcc + ' m (agora ±' + Math.round(acc) + ' m)'; hudSet(); return; }
    T.warn = '';
    const q = { g: [m.lng, m.lat], t: t || Date.now(), acc, spd: m.spd }, cd = T.cand;
    T.cand = q;
    if (!cd) return;
    const d = dist(cd.g, q.g), dt = Math.max(.5, (q.t - cd.t) / 1000);
    if (d > cd.acc + q.acc + 12 * dt + 5) return; // anterior não confirmado: descartado
    accept(cd);
  }
  function accept(q) {
    const L = T.pts[T.pts.length - 1];
    const jn = !!(T.join && L);
    let ns_ = !L || (T.gap && !jn);
    if (L && !ns_ && !jn) {
      const d = dist(L, q.g), dt = Math.max(.5, (q.t - (L[2] || q.t)) / 1000);
      if (d > 15 * dt + 2 * q.acc + 10 || (dt > 60 && d > 30)) ns_ = true;
      else if (d < 2) return;
    }
    if (ns_ && L) T.seg.push(T.pts.length);
    T.gap = false; T.join = false;
    if (!ns_ && L) { T.dist += dist(L, q.g); T.areaT = T.dist * T.width; }
    T.pts.push([+q.g[0].toFixed(7), +q.g[1].toFixed(7), q.t, q.spd != null && !isNaN(q.spd) ? +(+q.spd).toFixed(2) : null]);
    checkR(q.g);
    if (T.pts.length % 10 === 0) recSave();
    const n = Date.now();
    if (n - (T.lastA || 0) > 4000) { T.lastA = n; T.area = coverSeg(T.pts, T.seg, T.width, 900).areaU; }
    hudSet(); draw();
  }
  addPt = function (lng, lat) { // modo manual (toques)
    if (!T) return;
    const L = T.pts[T.pts.length - 1];
    if (L && dist(L, [lng, lat]) < .5) return;
    if (L) { T.dist += dist(L, [lng, lat]); T.areaT = T.dist * T.width; }
    T.pts.push([lng, lat, Date.now(), null]);
    if (T.pts.length > 1) T.area = coverSeg(T.pts, T.seg, T.width, 900).areaU;
    hudSet(); draw();
  };
  stopTrack = function (cancel) {
    if (!T) return;
    const t = T;
    if (t.f) GPS.subs = GPS.subs.filter(x => x !== t.f);
    clearInterval(t.iv);
    if (t.pause) t.pausedMs += Date.now() - t.pauseAt;
    if (!cancel && t.cand && t.mode === 'gps') { try { accept(t.cand); } catch (e) { } }
    T = null; mode = null; wake(false); blackOff();
    $('hud').classList.remove('on'); $('hud').style.background = '';
    try { localStorage.removeItem(REC_KEY); localStorage.removeItem(K + '_rec'); } catch (e) { }
    if (!cancel) {
      if (t.pts.length > 1) { const o = saveOp14(t); toast('Serviço salvo: ' + ha(o.area) + ' efetivos · ' + ha(o.areaT) + ' no total'); }
      else toast('Poucos pontos. Nada foi salvo.');
    }
    idleStop(); render();
  };

  /* ---------- cálculo de área com trechos separados ---------- */
  function segRanges(n, seg) {
    const s = (seg && seg.length ? seg : [0]).filter(i => i < n), r = [];
    for (let i = 0; i < s.length; i++) { const a = s[i], b = (i + 1 < s.length ? s[i + 1] : n) - 1; if (b > a) r.push([a, b]); }
    return r;
  }
  function coverSeg(tr, seg, w, maxPx) {
    if (!tr || tr.length < 2) return { areaU: 0, areaT: 0, len: 0 };
    const f = LOC(tr[0][0], tr[0][1]), m = tr.map(q => f(q[0], q[1])), b = bbox(m, w), sc = Math.min(3, maxPx / Math.max(b[2] - b[0], b[3] - b[1], 1));
    const c = document.createElement('canvas'); c.width = Math.ceil((b[2] - b[0]) * sc) + 1; c.height = Math.ceil((b[3] - b[1]) * sc) + 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.lineWidth = w * sc; x.lineJoin = 'round'; x.lineCap = 'butt'; x.strokeStyle = '#000'; x.beginPath();
    let len = 0;
    segRanges(tr.length, seg).forEach(([a, z]) => { for (let i = a; i <= z; i++) { const X = (m[i][0] - b[0]) * sc, Y = (m[i][1] - b[1]) * sc; if (i === a) x.moveTo(X, Y); else { x.lineTo(X, Y); len += Math.hypot(m[i][0] - m[i - 1][0], m[i][1] - m[i - 1][1]); } } });
    x.stroke();
    return { areaU: count(c, (d, i) => d[i + 3] > 127) / sc / sc, areaT: len * w, len };
  }
  function saveOp14(t) {
    const st = coverSeg(t.pts, t.seg, t.width, 2500), fim = t.fim || Date.now();
    const o = { id: uid(), type: t.type, impl: t.impl, implId: t.implId || '', width: t.width, oper: t.oper, color: t.color || '', date: t.t0, fim, track: t.pts, area: st.areaU, areaT: st.areaT, dist: st.len, dur: Math.max(0, fim - t.t0 - (t.pausedMs || 0)), over: st.areaT > 0 ? Math.max(0, (1 - st.areaU / st.areaT) * 100) : 0, v: 14 };
    if (t.seg && t.seg.length > 1) o.seg = t.seg.slice();
    if (t.rows && t.rows.n > 1 && t.rows.e > 0) o.rows = { n: t.rows.n, e: t.rows.e };
    o.pq = paddocksOf(o); S.ops.push(o); save(); return o;
  }
  saveOp = function (t, extra) { const o = saveOp14(Object.assign({ seg: [0] }, t)); if (extra) Object.assign(o, extra); return { area: o.area, sum: o.areaT }; };
  const opAreaT = o => o.areaT != null ? o.areaT : (o.manual ? o.area : (() => { let l = 0; segRanges(o.track.length, o.seg).forEach(([a, z]) => { for (let i = a + 1; i <= z; i++) l += dist(o.track[i - 1], o.track[i]); }); return l * o.width; })());

  // cobertura por piquete e vínculo com piquetes, respeitando os trechos
  function strokeTrack(x, o, f, b, sc) {
    x.beginPath();
    segRanges(o.track.length, o.seg).forEach(([a, z]) => { for (let i = a; i <= z; i++) { const r = f(o.track[i][0], o.track[i][1]), X = (r[0] - b[0]) * sc, Y = (r[1] - b[1]) * sc; i === a ? x.moveTo(X, Y) : x.lineTo(X, Y); } });
    x.stroke();
  }
  function padCanvas(p) {
    const f = LOC(p.c[0][0], p.c[0][1]), m = p.c.map(q => f(q[0], q[1])), b = bbox(m, 0), sc = Math.min(3, 1500 / Math.max(b[2] - b[0], b[3] - b[1], 1));
    const c = document.createElement('canvas'); c.width = Math.ceil((b[2] - b[0]) * sc) + 1; c.height = Math.ceil((b[3] - b[1]) * sc) + 1;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.beginPath(); m.forEach((q, i) => { const X = (q[0] - b[0]) * sc, Y = (q[1] - b[1]) * sc; i ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.fill();
    return { c, x, f, b, sc };
  }
  covP = function (p, type) {
    const k = padCanvas(p), tot = count(k.c, (d, i) => d[i + 3] > 127);
    k.x.globalCompositeOperation = 'source-atop'; k.x.strokeStyle = '#f00'; k.x.lineJoin = 'round';
    S.ops.filter(o => o.type === type && o.track && o.track.length > 1).forEach(o => { k.x.lineWidth = o.width * k.sc; strokeTrack(k.x, o, k.f, k.b, k.sc); });
    return tot ? count(k.c, (d, i) => d[i + 3] > 127 && d[i + 1] < 128) / tot : 0;
  };
  opIn = function (p, o) {
    if (!o.track || o.track.length < 2) return 0;
    const k = padCanvas(p);
    k.x.globalCompositeOperation = 'source-atop'; k.x.strokeStyle = '#f00'; k.x.lineJoin = 'round'; k.x.lineWidth = o.width * k.sc;
    strokeTrack(k.x, o, k.f, k.b, k.sc);
    return count(k.c, (d, i) => d[i + 3] > 127 && d[i + 1] < 128) / k.sc / k.sc;
  };

  /* ---------- corrigir saltos em serviços antigos ---------- */
  const JMP = new WeakMap();
  function jumpBreaks(o) {
    const tr = o.track, out = [], lim = Math.max(25, 6 * (o.width || 3)), brk = new Set(o.seg || [0]);
    for (let i = 1; i < tr.length; i++) {
      if (brk.has(i)) continue;
      const d = dist(tr[i - 1], tr[i]), dt = tr[i][2] && tr[i - 1][2] ? (tr[i][2] - tr[i - 1][2]) / 1000 : 0;
      if (dt > 0 ? (d / dt > 12 || (dt > 30 && d > 25)) : d > lim) out.push(i);
    }
    return out;
  }
  function hasJumps(o) { if (!o.track || o.track.length < 3) return false; let c = JMP.get(o); if (!c || c.n !== o.track.length) { c = { n: o.track.length, v: jumpBreaks(o).length > 0 }; JMP.set(o, c); } return c.v; }
  function fixJumps(o) {
    const br = new Set([...(o.seg || [0]), ...jumpBreaks(o)]), tr = o.track, nt = [], ns2 = [];
    let cur = [];
    const flush = () => { if (cur.length >= 3) { let l = 0; for (let i = 1; i < cur.length; i++) l += dist(cur[i - 1], cur[i]); if (l >= 5) { ns2.push(nt.length); nt.push(...cur); } } cur = []; };
    tr.forEach((q, i) => { if (i && br.has(i)) flush(); cur.push(q); }); flush();
    if (nt.length < 2) return toast('Não sobrou trajeto válido depois da correção.');
    const removed = tr.length - nt.length;
    o.track = nt; if (ns2.length > 1) o.seg = ns2; else delete o.seg;
    const st = coverSeg(o.track, o.seg, o.width, 2500);
    o.area = st.areaU; o.areaT = st.areaT; o.dist = st.len; o.over = st.areaT > 0 ? Math.max(0, (1 - st.areaU / st.areaT) * 100) : 0;
    o.pq = paddocksOf(o); PASS.delete(o); JMP.delete(o); save(); render();
    toast('Saltos corrigidos' + (removed ? ' (' + removed + ' ponto(s) soltos removidos)' : '') + '. Efetiva: ' + ha(o.area));
  }

  /* =========================================================
     4. DESENHO DOS TRAJETOS: mais escuro onde passou mais vezes
     ========================================================= */
  const PASS = new WeakMap();
  // divide o trajeto em "passadas" nas manobras de cabeceira; cada passada é pintada separada,
  // então onde duas passadas se sobrepõem a cor acumula e fica mais escura
  function passesOf(o) {
    const tr = o.track; let c = PASS.get(o);
    if (c && c.n === tr.length) return c.p;
    const out = [];
    segRanges(tr.length, o.seg).forEach(([a, z]) => {
      const f = LOC(tr[a][0], tr[a][1]);
      let s = a, last = a, rx = null, ry = null;
      for (let i = a + 1; i <= z; i++) {
        const p = f(tr[last][0], tr[last][1]), q = f(tr[i][0], tr[i][1]), dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
        if (L < 4 && i < z) continue;
        if (!L) continue;
        const ux = dx / L, uy = dy / L;
        if (rx != null && ux * rx + uy * ry < -.1) { out.push([s, last]); s = last; rx = ux; ry = uy; }
        else if (rx == null) { rx = ux; ry = uy; }
        else { rx = rx * .75 + ux * .25; ry = ry * .75 + uy * .25; const n = Math.hypot(rx, ry) || 1; rx /= n; ry /= n; }
        last = i;
      }
      out.push([s, z]);
    });
    let bb = [180, 90, -180, -90]; tr.forEach(q => { bb = [Math.min(bb[0], q[0]), Math.min(bb[1], q[1]), Math.max(bb[2], q[0]), Math.max(bb[3], q[1])]; });
    PASS.set(o, { n: tr.length, p: out, bb });
    return out;
  }
  function onScreen(o) { const c = PASS.get(o); if (!c) return true; const a = sp(c.bb[0], c.bb[3]), b = sp(c.bb[2], c.bb[1]); return !(b[0] < -50 || a[0] > W + 50 || a[1] > H + 50 || b[1] < -50); }
  function drawTrack(o, m, upto, extra, live) {
    const tr = o.track, col = o.color || COR[o.type] || '#fff', ps = passesOf(o);
    if (!live && !onScreen(o)) return;
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, o.width / m); ctx.globalAlpha = S.ovA || .4;
    for (const [a, b] of ps) {
      if (a > upto) break;
      const z = Math.min(b, upto);
      ctx.beginPath();
      for (let i = a; i <= z; i++) { const s = sp(tr[i][0], tr[i][1]); i === a ? ctx.moveTo(s[0], s[1]) : ctx.lineTo(s[0], s[1]); }
      if (extra && b > upto && z === upto) { const s = sp(extra[0], extra[1]); ctx.lineTo(s[0], s[1]); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (live) {
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5;
      segRanges(tr.length, o.seg).forEach(([a, z]) => { if (a > upto) return; ctx.beginPath(); for (let i = a; i <= Math.min(z, upto); i++) { const s = sp(tr[i][0], tr[i][1]); i === a ? ctx.moveTo(s[0], s[1]) : ctx.lineTo(s[0], s[1]); } if (extra && z > upto) { const s = sp(extra[0], extra[1]); ctx.lineTo(s[0], s[1]); } ctx.stroke(); });
    }
  }
  window.drawOpsV14 = function (m) {
    ctx.save(); ctx.lineCap = 'butt'; ctx.lineJoin = 'round';
    if (S.lay.o !== false) S.ops.forEach(o => { if (S.filt[o.type] === false || o.hide || !o.track || o.track.length < 2 || (RP && RP.o === o) || o === window.EDO) return; drawTrack(o, m, o.track.length - 1, null, false); });
    if (T && T.ow && T.pts.length > 1) { T.ow.color = T.color; drawTrack(T.ow, m, T.pts.length - 1, null, true); }
    if (RP) drawReplay(m);
    ctx.restore();
  };

  /* =========================================================
     5. ÍCONES VETORIAIS: marcadores e "minha posição"
     ========================================================= */
  const IMG = {};
  function svgImg(key, svg) {
    let i = IMG[key];
    if (!i) {
      i = new Image(); i.onload = () => { i.ok = 1; draw(); };
      // rasteriza em tamanho 3x para ficar nítido em telas Retina
      const big = svg.replace(/width="(\d+)" height="(\d+)"/, (_, w, h) => 'width="' + w * 3 + '" height="' + h * 3 + '"');
      i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(big); IMG[key] = i;
    }
    return i;
  }
  const EMO = { saleiro: '🧂', poco: '🕳️', caixa: '🛢️', energia: '⚡', solar: '☀️', combustivel: '⛽', antena: '📡', arvore: '🌳', ponte: '🌉', atencao: '⚠️' };
  Object.keys(MK).forEach(k => { if (!PT[k]) PT[k] = [MK[k][0], EMO[k] || '📍', MK[k][2]]; else { PT[k][0] = MK[k][0]; PT[k][2] = MK[k][2]; } });
  const mkOf = t => MK[t] || MK.outro;
  const icoHtml = (t, sz) => '<span class="ico" style="width:' + (sz || 30) + 'px;height:' + (sz || 30) + 'px">' + glyphSvg(mkOf(t)[1], mkOf(t)[0], 'badge') + '</span>';

  // lista de marcadores com os mesmos ícones do mapa
  renderPts = function () {
    const row = p => '<div class="li"><span class="lico">' + icoHtml(p.type) + '</span><div class="t"><b>' + esc(p.name) + '</b><small>' + esc(mkOf(p.type)[2]) + (p.obs ? ' · ' + esc(p.obs) : '') + '</small></div><div class="acts"><button class="btn s" data-zp="' + p.id + '">Ver</button><button class="btn s" data-mm="' + p.id + '">Mover</button><button class="btn s" data-me="' + p.id + '">Editar</button><button class="btn s" data-mh="' + p.id + '">' + (p.hide ? 'Mostrar' : 'Ocultar') + '</button><button class="btn s dn" data-dpt="' + p.id + '">Excluir</button></div></div>', grp = {};
    S.points.forEach(p => { if (p.grp) (grp[p.grp] = grp[p.grp] || []).push(p); });
    $('lPt').innerHTML = S.points.filter(p => !p.grp).map(row).join('') + Object.keys(grp).map(id => { const g = grp[id], nm = g[0].gn || g[0].name.replace(/\s*\d+$/, ''); return '<div class="li"><span class="lico">' + icoHtml(g[0].type) + '</span><div class="t"><b>' + esc(nm) + '</b><small>' + g.length + ' pontos · ' + esc(mkOf(g[0].type)[2]) + (g[0].r ? ' · alcance ' + g[0].r + ' m' : '') + '</small></div><div class="acts"><button class="btn s" data-gz="' + id + '">Ver</button><button class="btn s" data-gh="' + id + '">' + (g.every(p => p.hide) ? 'Mostrar' : 'Ocultar') + '</button><button class="btn s" data-gr="' + id + '">Nome / alcance</button><button class="btn s dn" data-gx="' + id + '">Excluir tudo</button></div><details style="width:100%"><summary style="color:var(--mut);cursor:pointer">Ver os ' + g.length + ' pontos</summary>' + g.map(row).join('') + '</details></div>'; }).join('') || '<div class="empty">Nenhum marcador. Use ＋ Criar › Marcador.</div>';
  };

  /* ---------- diálogo genérico ---------- */
  document.body.insertAdjacentHTML('beforeend', '<dialog id="vdlg"></dialog>');
  function vdlg(html, mount) {
    return new Promise(res => {
      const d = $('vdlg'); let val = null;
      d.innerHTML = html; d.onclose = () => res(val);
      mount(d, v => { val = v; d.close(); });
      d.showModal();
    });
  }

  /* ---------- novo / editar marcador: sempre pergunta o tipo ---------- */
  function markerDlg(p, nameDef) {
    const v = p || {}; let sel = v.type || null;
    const grid = Object.keys(MK).map(k => '<button type="button" class="mkb' + (k === sel ? ' on' : '') + '" data-k="' + k + '">' + glyphSvg(MK[k][1], MK[k][0], 'badge') + '<span>' + esc(MK[k][2]) + '</span></button>').join('');
    return vdlg('<form><h2>' + (p ? 'Editar marcador' : 'Novo marcador') + '</h2><label>Tipo do marcador</label><div class="mkg">' + grid + '</div>' +
      '<label>Nome</label><input name="n" value="' + esc(v.name || nameDef || '') + '" placeholder="Ex.: Câmera do curral">' +
      '<label style="margin-top:8px">Camada</label><select name="l">' + S.layers.map(x => '<option value="' + x.id + '"' + ((v.layer || S.al || 'l0') === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select>' +
      '<label style="margin-top:8px">Observações</label><textarea name="o">' + esc(v.obs || '') + '</textarea>' +
      '<label class="ck"><input type="checkbox" name="so"' + (v.sObs ? ' checked' : '') + '> Mostrar as observações no mapa</label>' +
      '<label class="ck"><input type="checkbox" name="hn"' + (v.hName ? ' checked' : '') + '> Ocultar o nome no mapa</label>' +
      (window.G15grpSel ? G15grpSel(v.gid) : '') +
      (p ? '' : '<label class="ck ser"><input type="checkbox" name="ser"> <span><b>Modo série</b><small>Depois de salvar, cada toque no mapa cria outro deste tipo, com o nome numerado. Sem perguntar de novo.</small></span></label>') +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn pri">Salvar</button></div></form>', (d, done) => {
        const nm = d.querySelector('[name=n]');
        if (!v.name && !nameDef) nm.dataset.auto = 1;
        nm.oninput = () => delete nm.dataset.auto;
        d.querySelector('.mkg').onclick = e => { const b = e.target.closest('.mkb'); if (!b) return; sel = b.dataset.k; qa('.mkb', d).forEach(x => x.classList.toggle('on', x === b)); if (nm.dataset.auto || !nm.value.trim()) { nm.value = MK[sel][2]; nm.dataset.auto = 1; } };
        d.querySelector('[data-x]').onclick = () => done(null);
        d.querySelector('form').onsubmit = e => { e.preventDefault(); if (!sel) { toast('Escolha o tipo do marcador.'); return; } const f = new FormData(e.target); const o = { type: sel, name: (f.get('n') || '').trim() || MK[sel][2], layer: f.get('l'), obs: f.get('o') || '', sObs: !!f.get('so'), hName: !!f.get('hn') }; if (f.has('g')) o.gid = f.get('g') === '+' ? '+' + (f.get('gn') || '') : (f.get('g') || undefined); if (f.get('ser')) o.ser = 1; done(o); };
      });
  }
  async function newMarkerAt(g, nameDef) {
    const r = await markerDlg(null, nameDef); if (!r) return;
    const ser = r.ser; delete r.ser; if (window.G15gid) r.gid = G15gid(r.gid);
    S.points.push(Object.assign({ id: uid(), lng: g[0], lat: g[1] }, r)); save(); render(); draw();
    if (ser && window.G15serM) G15serM(r); else toast('Marcador salvo: ' + mkOf(r.type)[2]);
  }
  ptDlg = async function (p) { const r = await markerDlg(p); if (r) { if (window.G15gid) r.gid = G15gid(r.gid); Object.assign(p, r); if (!p.gid) delete p.gid; save(); render(); } };
  const _tap14 = tap;
  tap = async function (x, y) {
    if (mode === 'point') { const g = ll(x, y); mode = null; drawBar(); return newMarkerAt(g); }
    return _tap14(x, y);
  };
  ptStart = async function () {
    if (T) return toast('Finalize a gravação antes de desenhar.');
    const m = await pickArea('Novo marcador: onde?', [['tap', '👆 Tocar no mapa'], ['gps', '📍 Na minha posição agora'], ['coord', '⌖ Digitar coordenada'], ['sv', '★ Usar coordenada salva']]);
    if (!m) return;
    if (m === 'tap') { cancelDraw(); mode = 'point'; drawBar(); toast('Toque no mapa onde fica o marcador.'); return; }
    let g = null;
    if (m === 'gps') { const r = await getGps(); if (r) g = [r[0], r[1]]; }
    else if (m === 'coord') { const r = await ask('Coordenada do marcador', [{ k: 'c', l: 'Latitude, longitude (ex.: -14.8612, -40.8441)' }], 'Continuar'); if (!r) return; const c = parseCoords(r.c)[0]; if (!c || !okLL(c)) return toast('Coordenada inválida.'); g = c; }
    else { if (!S.coords.length) return toast('Nenhuma coordenada salva ainda.'); const r = await ask('Coordenada salva', [{ k: 's', l: 'Qual?', s: S.coords.map(c => [c.id, c.name]) }], 'Usar'); if (!r) return; const c = S.coords.find(x => x.id === r.s); if (c) g = [c.lng, c.lat]; }
    if (!g) return;
    V.lng = g[0]; V.lat = g[1]; V.z = Math.min(maxZ(), Math.max(V.z, 17)); draw();
    newMarkerAt(g);
  };
  { const o = $('bPt').onclick; $('bPt').onclick = function (e) { if (e && e.isTrusted) { if (guard()) ptStart(); return; } return o.call(this, e); }; }
  $('bCoordPt').onclick = () => ptStart();
  // "→ Marcador" nas coordenadas salvas
  document.body.addEventListener('click', e => { const b = e.target.closest('[data-ck]'); if (!b) return; e.stopPropagation(); const c = S.coords.find(x => x.id === b.dataset.ck); if (c) newMarkerAt([c.lng, c.lat], c.name); }, true);
  if ($('ptType')) $('ptType').parentNode.style.display = 'none';

  /* ---------- ícone de "minha posição" ---------- */
  window.ME_CUSTOM = true;
  const ME_COLORS = ['#2f80ff', '#1f7a52', '#e53935', '#fb8c00', '#fdd835', '#8e24aa', '#212121', '#ffffff'];
  function meKey() { const t = S.meTrk || 'trator'; return T && T.mode === 'gps' && t !== 'same' ? t : (S.meIcon || 'ponto'); }
  function drawBadge(s, key, col, h, r) {
    if (key === 'ponto') {
      if (h != null) { const a = (h - 90) * Math.PI / 180; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.arc(s[0], s[1], 38, a - .5, a + .5); ctx.closePath(); ctx.fillStyle = 'rgba(47,128,255,.35)'; ctx.fill(); }
      ctx.beginPath(); ctx.arc(s[0], s[1], 8, 0, 7); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); return;
    }
    if (key === 'seta') {
      ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate((h || 0) * Math.PI / 180);
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(12, 13); ctx.lineTo(0, 7); ctx.lineTo(-12, 13); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); ctx.lineJoin = 'round'; ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.restore(); return;
    }
    r = r || 19;
    if (h != null) { // ponteiro de direção em volta do círculo
      const a = (h - 90) * Math.PI / 180, cx = s[0] + Math.cos(a) * (r + 5), cy = s[1] + Math.sin(a) * (r + 5);
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * 9, cy + Math.sin(a) * 9); ctx.lineTo(cx + Math.cos(a + 2.2) * 7, cy + Math.sin(a + 2.2) * 7); ctx.lineTo(cx + Math.cos(a - 2.2) * 7, cy + Math.sin(a - 2.2) * 7); ctx.closePath();
      ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    }
    const flip = !ME_NOFLIP[key] && h != null && h > 180 && h < 360;
    const im = svgImg('me:' + key + col + (flip ? 1 : 0), glyphSvg(key, col, 'badge', flip));
    if (im.ok) { ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 6; ctx.drawImage(im, s[0] - r, s[1] - r, r * 2, r * 2); ctx.shadowBlur = 0; }
    else { ctx.beginPath(); ctx.arc(s[0], s[1], r, 0, 7); ctx.fillStyle = col; ctx.fill(); }
  }
  function drawMe() {
    if (!me) return;
    const s = sp(me.lng, me.lat), m = mpp(), col = S.meColor || '#2f80ff';
    if (me.acc) { ctx.beginPath(); ctx.arc(s[0], s[1], me.acc / m, 0, 7); ctx.fillStyle = 'rgba(47,128,255,.16)'; ctx.fill(); }
    const h = hdgNow();
    drawBadge(s, meKey(), col, h != null ? h : (GPS.lastH != null ? GPS.lastH : null));
  }
  async function meDlg() {
    let k = S.meIcon || 'ponto', c = S.meColor || '#2f80ff';
    const grid = () => Object.keys(ME_ICONS).map(x => '<button type="button" class="mkb' + (x === k ? ' on' : '') + '" data-k="' + x + '">' + glyphSvg(x === 'ponto' ? 'outro' : x, c, 'badge') + '<span>' + esc(ME_ICONS[x]) + '</span></button>').join('');
    const r = await vdlg('<form><h2>Ícone da minha posição</h2><div class="mkg" id="meg">' + grid() + '</div><label>Cor</label><div class="sw">' + ME_COLORS.map(x => '<button type="button" data-c="' + x + '" style="background:' + x + '"' + (x === c ? ' class="on"' : '') + '></button>').join('') + '</div>' +
      '<label style="margin-top:10px">Durante o serviço do trator, usar</label><select name="trk"><option value="same">O mesmo ícone</option>' + Object.keys(ME_ICONS).filter(x => x !== 'ponto').map(x => '<option value="' + x + '"' + ((S.meTrk || 'trator') === x ? ' selected' : '') + '>' + esc(ME_ICONS[x]) + '</option>').join('') + '</select>' +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn pri">Salvar</button></div></form>', (d, done) => {
        d.querySelector('#meg').onclick = e => { const b = e.target.closest('.mkb'); if (!b) return; k = b.dataset.k; qa('#meg .mkb', d).forEach(x => x.classList.toggle('on', x === b)); };
        d.querySelector('.sw').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; c = b.dataset.c; qa('.sw button', d).forEach(x => x.classList.toggle('on', x === b)); d.querySelector('#meg').innerHTML = grid(); };
        d.querySelector('[data-x]').onclick = () => done(null);
        d.querySelector('form').onsubmit = e => { e.preventDefault(); done({ k, c, trk: new FormData(e.target).get('trk') }); };
      });
    if (!r) return;
    S.meIcon = r.k; S.meColor = r.c; S.meTrk = r.trk; save(); draw();
    if (!me) toast('Ícone salvo. Ligue “Minha posição” para ver no mapa.');
  }
  { const b = document.createElement('button'); b.id = 'lvIco'; b.textContent = '🎨 Ícone'; b.onclick = meDlg; $('lvOff').before(b); }

  /* =========================================================
     6. IMPLEMENTOS e tela do trator
     ========================================================= */
  const IMPL_T = { grade: 'Grade', arado: 'Arado', rocadeira: 'Roçadeira', pulverizador: 'Pulverizador', adubadeira: 'Adubadeira / distribuidor', plantadeira: 'Plantadeira', subsolador: 'Subsolador', enxada: 'Enxada rotativa', carreta: 'Carreta', outro: 'Outro' };
  const IMPL_S = { grade: 'gradear', arado: 'arar', rocadeira: 'rocar', pulverizador: 'pulverizar', adubadeira: 'adubar', plantadeira: 'plantar', subsolador: 'subsolar', enxada: 'gradear' };
  {
    const host = $('opType').closest('.row');
    host.insertAdjacentHTML('beforebegin', '<div class="row"><div><label>Implemento salvo</label><select id="implSel"></select></div><div style="flex:0 0 auto;display:flex;align-items:flex-end"><button class="btn" id="bImpl" type="button">Implementos</button></div></div>');
    $('impl').closest('.row').insertAdjacentHTML('afterend', '<div class="row"><div><label>Cor do trajeto</label><input type="color" id="opCol" style="height:42px;padding:2px"></div><div><label>Precisão mínima do GPS</label><select id="trkAcc"><option value="8">8 m (exigente)</option><option value="10">10 m</option><option value="15">15 m (recomendado)</option><option value="20">20 m</option><option value="25">25 m (tolerante)</option></select></div></div>');
  }
  function implOpts() { $('implSel').innerHTML = '<option value="">— nenhum (digitar abaixo) —</option>' + S.impls.map(i => '<option value="' + i.id + '">' + esc(i.name) + ' · ' + fmt(i.larg, 1) + ' m</option>').join(''); if (S.lastImpl && S.impls.some(i => i.id === S.lastImpl)) $('implSel').value = S.lastImpl; }
  function implApply() {
    const i = S.impls.find(x => x.id === $('implSel').value); S.lastImpl = $('implSel').value;
    if (i) { $('impl').value = i.name; $('wid').value = i.larg; if (i.serv && NOME[i.serv]) { $('opType').value = i.serv; updWarn(); } if (i.cor) { $('opCol').value = i.cor; $('opCol').dataset.t = 1; } }
    if (!$('opCol').dataset.t) $('opCol').value = COR[$('opType').value] || '#e5c317';
    if (window.G17impl) G17impl(i);
  }
  $('implSel').onchange = () => { implApply(); save(); };
  $('opType').addEventListener('change', () => { if (!$('opCol').dataset.t) $('opCol').value = COR[$('opType').value] || '#e5c317'; });
  $('opCol').oninput = () => $('opCol').dataset.t = 1;
  $('trkAcc').onchange = () => { S.trkAcc = +$('trkAcc').value; save(); };
  async function implDlg(i) {
    const v = i || {};
    const r = await ask((i ? 'Editar' : 'Novo') + ' implemento', [
      { k: 'name', l: 'Nome (ex.: Grade aradora 14 discos)', v: v.name },
      { k: 'tipo', l: 'Tipo', s: Object.keys(IMPL_T).map(k => [k, IMPL_T[k]]), v: v.tipo || 'grade' },
      { k: 'larg', l: 'Largura útil de trabalho (m)', v: v.larg != null ? String(v.larg).replace('.', ',') : '' },
      { k: 'lin', l: 'Nº de linhas (plantadeira, opcional)', v: v.lin || '' },
      { k: 'esp', l: 'Espaçamento entre linhas (cm, opcional)', v: v.esp ? String(v.esp).replace('.', ',') : '' },
      { k: 'lt', l: 'Largura total / de transporte (m, opcional)', v: v.lt != null ? String(v.lt).replace('.', ',') : '' },
      { k: 'serv', l: 'Serviço padrão', s: [['', '—']].concat(Object.keys(NOME).map(k => [k, NOME[k]])), v: v.serv || '' },
      { k: 'cor', l: 'Cor do trajeto', c: 1, v: v.cor || '#e5c317' },
      { k: 'obs', l: 'Observações (ex.: nº de discos, bicos, regulagem)', t: 1, v: v.obs }]);
    if (!r) return null;
    const lin = Math.round(n2(r.lin)), esp = n2(r.esp);
    let larg = n2(r.larg);
    if (!(larg > 0) && lin > 1 && esp > 0) larg = +(lin * esp / 100).toFixed(2);
    if (!r.name.trim() || !(larg > 0)) { toast('Informe o nome e a largura útil.'); return null; }
    return { lin: lin > 1 && esp > 0 ? lin : null, esp: lin > 1 && esp > 0 ? esp : null, name: r.name.trim(), tipo: r.tipo, larg, lt: n2(r.lt) > 0 ? n2(r.lt) : null, serv: r.serv || IMPL_S[r.tipo] || '', cor: r.cor, obs: r.obs };
  }
  function implList() {
    return '<h2>Implementos</h2>' + (S.impls.map(i => '<div class="li"><div class="t"><b>' + esc(i.name) + '</b><small>' + esc(IMPL_T[i.tipo] || '') + ' · ' + fmt(i.larg, 1) + ' m útil' + (i.lin ? ' · ' + i.lin + ' linhas × ' + fmt(i.esp, 0) + ' cm' : '') + (i.lt ? ' · ' + fmt(i.lt, 1) + ' m total' : '') + (i.serv ? ' · ' + esc(NOME[i.serv] || '') : '') + '</small></div><div class="acts"><button type="button" class="btn s" data-ie="' + i.id + '">Editar</button><button type="button" class="btn s dn" data-ix="' + i.id + '">Excluir</button></div></div>').join('') || '<div class="empty">Nenhum implemento salvo.</div>') +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-x>Fechar</button><button type="button" class="btn pri" data-in>+ Novo implemento</button></div>';
  }
  async function implManage() {
    const act = await vdlg(implList(), (d, done) => { d.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.x != null) done(null); else if (b.dataset.in != null) done({ n: 1 }); else if (b.dataset.ie) done({ e: b.dataset.ie }); else if (b.dataset.ix) done({ x: b.dataset.ix }); }; });
    if (!act) return;
    if (act.n) { const r = await implDlg(); if (r) { const i = Object.assign({ id: uid() }, r); S.impls.push(i); S.lastImpl = i.id; } }
    if (act.e) { const i = S.impls.find(x => x.id === act.e), r = await implDlg(i); if (r) Object.assign(i, r); }
    if (act.x && confirm('Excluir este implemento? Os serviços já gravados não mudam.')) S.impls = S.impls.filter(x => x.id !== act.x);
    save(); implOpts(); implApply(); implManage();
  }
  $('bImpl').onclick = implManage;

  /* ---------- histórico de serviços ---------- */
  function opRow(o) {
    const col = o.color || COR[o.type] || '#888', aU = o.area || 0, aT = opAreaT(o), rep = Math.max(0, aT - aU), dur = o.dur || (o.fim - o.date), h = dur / 36e5;
    const pqs = (o.pq || []).map(x => { const p = S.paddocks.find(q => q.id === x.id); if (!p) return ''; const pa = pArea(p.c); return esc(p.name) + ': ' + fmt(x.a / 1e4) + ' de ' + fmt(pa / 1e4) + ' ha (' + fmt(Math.min(100, x.a / pa * 100), 0) + '%)'; }).filter(Boolean).join(' · ');
    const jp = !o.manual && hasJumps(o);
    return '<div class="li"><span class="dot" style="background:' + col + '"></span><div class="t"><b>' + esc(NOME[o.type] || o.type) + '</b> · ' + new Date(o.date).toLocaleDateString('pt-BR') +
      '<small>' + (o.manual ? 'Lançamento manual · ' + ha(aU) : 'Efetiva <b>' + ha(aU) + '</b> · Total trabalhado <b>' + ha(aT) + '</b>' + (rep > 50 ? ' (' + ha(rep) + ' de repasse)' : '')) + '</small>' +
      '<small>' + esc(o.impl || 'sem implemento') + ' · ' + fmt(o.width || 0, 1) + ' m · ' + esc(o.oper || '—') + (!o.manual && h > 0 ? ' · ' + fmtDur(dur) + ' · ' + fmt(aU / 1e4 / h, 2) + ' ha/h' : '') + '</small>' +
      (pqs ? '<small>' + pqs + '</small>' : '') + (jp ? '<small style="color:var(--dn)">⚠ Trajeto com saltos de GPS (linhas retas longas)</small>' : '') + '</div>' +
      '<div class="acts">' + (o.manual ? '' : '<button class="btn s pri" data-oplay="' + o.id + '">▶ Rever percurso</button>') + '<button class="btn s" data-og="' + o.id + '">+ Gasto</button>' + (o.manual ? '' : '<button class="btn s" data-ocol="' + o.id + '">Cor</button>') + '<button class="btn s" data-h="' + o.id + '">' + (o.hide ? 'Mostrar' : 'Ocultar') + '</button>' + (jp ? '<button class="btn s" data-ofix="' + o.id + '">Corrigir saltos</button>' : '') + '<button class="btn s dn" data-do="' + o.id + '">Excluir</button></div></div>';
  }
  function renderOps() { $('lO').innerHTML = S.ops.slice().reverse().filter(o => S.filt[o.type] !== false).map(opRow).join('') || '<div class="empty">Nenhuma operação registrada.</div>'; }
  document.body.addEventListener('click', async e => {
    const b = e.target.closest('[data-oplay],[data-ocol],[data-ofix]'); if (!b) return;
    const o = S.ops.find(x => x.id === (b.dataset.oplay || b.dataset.ocol || b.dataset.ofix)); if (!o) return;
    if (b.dataset.oplay) replayOpen(o);
    if (b.dataset.ocol) { const r = await ask('Cor do trajeto', [{ k: 'c', l: 'Cor', c: 1, v: o.color || COR[o.type] }]); if (r) { o.color = r.c; save(); render(); } }
    if (b.dataset.ofix && confirm('Separar o trajeto onde o GPS deu saltos e remover pontos soltos? Isso recalcula a área.')) fixJumps(o);
  });
  $('bCsv').onclick = () => dl('operacoes-' + day() + '.csv', '﻿data;servico;implemento;largura_m;operador;area_efetiva_ha;area_total_ha;repasse_ha;duracao_min;piquetes\n' + S.ops.map(o => { const aT = opAreaT(o); return [new Date(o.date).toLocaleString('pt-BR'), NOME[o.type] || o.type, o.impl, o.width, o.oper, (o.area / 1e4).toFixed(2).replace('.', ','), (aT / 1e4).toFixed(2).replace('.', ','), (Math.max(0, aT - o.area) / 1e4).toFixed(2).replace('.', ','), ((o.dur || (o.fim - o.date)) / 6e4).toFixed(0), pqNames(o)].map(v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"').join(';'); }).join('\n'), 'text/csv');
  const _dash = dash;
  dash = function () { _dash(); const k = document.querySelector('#dash .kpis'); if (!k) return; const tT = S.ops.reduce((a, o) => a + opAreaT(o), 0), tU = S.ops.reduce((a, o) => a + o.area, 0); k.children[1].querySelector('small').textContent = 'ha efetivos trabalhados'; k.insertAdjacentHTML('beforeend', '<div class="kpi"><b>' + fmt(tT / 1e4, 1) + '</b><small>ha no total (com repasse)</small></div><div class="kpi"><b>' + fmt(Math.max(0, tT - tU) / 1e4, 1) + '</b><small>ha de repasse</small></div>'); };

  /* =========================================================
     7. REPLAY (como no Strava): play, pause, stop, dados configuráveis e vídeo
     ========================================================= */
  let RP = null;
  const STATS = [
    ['time', 'tempo', st => fmtDur(st.t)], ['spd', 'km/h', st => fmt(st.v * 3.6, 1)],
    ['pace', 'ritmo (min/ha)', st => st.au > 100 ? fmt(st.t / 6e4 / (st.au / 1e4), 0) : '—'], ['dist', 'km', st => fmt(st.d / 1000, 2)],
    ['au', 'ha efetivos', st => fmt(st.au / 1e4)], ['at', 'ha total', st => fmt(st.at / 1e4)]
  ];
  const statOn = k => !S.rpStats || S.rpStats[k] !== false;
  const SPEEDS = [1, 2, 5, 10, 20, 30, 60, 120, 300];
  document.getElementById('mapw').insertAdjacentHTML('beforeend', '<div id="rpl"><div class="rh"><b id="rpT"></b><span class="rhb"><button id="rpEye" title="Mostrar/ocultar dados">👁</button><button id="rpCfg" title="Escolher os dados">⚙</button><button id="rpVid" title="Salvar vídeo">🎬</button><button id="rpX" title="Fechar">✕</button></span></div>' +
    '<div class="rg" id="rpG"></div>' +
    '<input type="range" id="rpBar" min="0" max="1000" value="0" step="1">' +
    '<div class="rb"><button id="rpPlay" class="pri">▶ Play</button><button id="rpStop">■ Stop</button><span class="spd"><button id="rpSm" aria-label="Mais devagar">−</button><b id="rpSpdB">30×</b><button id="rpSp" aria-label="Mais rápido">+</button></span><button id="rpFol" class="on" title="Seguir">⌖</button></div></div>');
  function rpGrid() {
    const on = STATS.filter(x => statOn(x[0]));
    $('rpG').innerHTML = on.map(x => '<div><b data-st="' + x[0] + '">—</b><small>' + x[1] + '</small></div>').join('');
    $('rpG').style.display = S.rpHide || !on.length ? 'none' : '';
    $('rpG').style.gridTemplateColumns = 'repeat(' + Math.min(on.length, innerWidth < 600 ? 3 : 6) + ',1fr)';
    $('rpEye').classList.toggle('off', !!S.rpHide);
  }
  async function unionCum(o) {
    const tr = o.track, n = tr.length, w = o.width, f = LOC(tr[0][0], tr[0][1]), m = tr.map(q => f(q[0], q[1])), b = bbox(m, w), sc = Math.min(2, 1400 / Math.max(b[2] - b[0], b[3] - b[1], 1));
    const c = document.createElement('canvas'); c.width = Math.ceil((b[2] - b[0]) * sc) + 2; c.height = Math.ceil((b[3] - b[1]) * sc) + 2;
    const x = c.getContext('2d', { willReadFrequently: true }); x.lineWidth = w * sc; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = '#000';
    const brk = new Set(o.seg || [0]), out = new Float64Array(n), pad = w * sc / 2 + 2, cnt = d => { let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 127) k++; return k; };
    let tot = 0;
    for (let i = 1; i < n; i++) {
      if (!brk.has(i)) {
        const X0 = (m[i - 1][0] - b[0]) * sc, Y0 = (m[i - 1][1] - b[1]) * sc, X1 = (m[i][0] - b[0]) * sc, Y1 = (m[i][1] - b[1]) * sc;
        const bx = Math.max(0, Math.floor(Math.min(X0, X1) - pad)), by = Math.max(0, Math.floor(Math.min(Y0, Y1) - pad)), bw = Math.min(c.width - bx, Math.ceil(Math.abs(X1 - X0) + 2 * pad) + 1), bh = Math.min(c.height - by, Math.ceil(Math.abs(Y1 - Y0) + 2 * pad) + 1);
        if (bw > 0 && bh > 0) { const a0 = cnt(x.getImageData(bx, by, bw, bh).data); x.beginPath(); x.moveTo(X0, Y0); x.lineTo(X1, Y1); x.stroke(); tot += (cnt(x.getImageData(bx, by, bw, bh).data) - a0) / sc / sc; }
      }
      out[i] = tot;
      if (i % 300 === 0) await new Promise(r => setTimeout(r, 0));
    }
    const k = o.area && tot ? o.area / tot : 1; for (let i = 0; i < n; i++) out[i] *= k;
    return out;
  }
  // prepara a linha do tempo de um serviço (pausas longas viram 2 s)
  async function rpPrep(o) {
    const tr = o.track, n = tr.length, brk = new Set(o.seg || [0]);
    let times;
    if (tr.every(q => q[2])) times = tr.map(q => q[2]);
    else { const d = [0]; for (let i = 1; i < n; i++) d.push(d[i - 1] + (brk.has(i) ? 0 : dist(tr[i - 1], tr[i]))); const D = (o.fim > o.date ? o.fim - o.date : n * 2000), tot = d[n - 1] || 1; times = d.map(x => o.date + x / tot * D); }
    const tl = [0], cd = [0], aT = [0];
    for (let i = 1; i < n; i++) { let dt = times[i] - times[i - 1]; if (dt > 20000 || dt < 0) dt = 2000; tl.push(tl[i - 1] + dt); const d = brk.has(i) ? 0 : dist(tr[i - 1], tr[i]); cd.push(cd[i - 1] + d); aT.push(cd[i] * o.width); }
    const spd = tr.map((q, i) => { if (q[3] != null) return q[3]; if (!i || brk.has(i)) return 0; const dt = (times[i] - times[i - 1]) / 1000; return dt > 0 ? dist(tr[i - 1], q) / dt : 0; });
    return { o, tl, cd, aT, aU: await unionCum(o), spd, end: tl[n - 1] };
  }
  // estado do replay num instante t (ms da linha do tempo)
  function rpState(R, t) {
    const tl = R.tl, tr = R.o.track, n = tl.length;
    let lo = 0, hi = n - 1; while (lo < hi) { const md = (lo + hi + 1) >> 1; if (tl[md] <= t) lo = md; else hi = md - 1; }
    const i = lo, j = Math.min(n - 1, i + 1), brk = R.o.seg && R.o.seg.includes(j);
    const u = j > i && !brk ? Math.min(1, (t - tl[i]) / Math.max(1, tl[j] - tl[i])) : 0, L = (a, b) => a + (b - a) * u;
    let k = i; while (k > 0 && dist(tr[k], tr[j]) < .5) k--;
    return { t, i, brk, pos: [L(tr[i][0], tr[j][0]), L(tr[i][1], tr[j][1])], hdg: dist(tr[k], tr[j]) > .5 ? bearing(tr[k], tr[j]) : null, au: L(R.aU[i], R.aU[j]), at: L(R.aT[i], R.aT[j]), d: L(R.cd[i], R.cd[j]), v: R.spd[j] || 0 };
  }
  async function replayOpen(o) {
    if (T) return toast('Finalize a gravação antes.');
    replayClose(); cancelDraw();
    if (!o.track || o.track.length < 2) return;
    toast('Preparando o replay…');
    const R = await rpPrep(o);
    // velocidade inicial: o replay dura uns 40 s
    const want = R.end / 40000; let sp = SPEEDS[0]; SPEEDS.forEach(v => { if (Math.abs(Math.log(v / want)) < Math.abs(Math.log(sp / want))) sp = v; });
    RP = Object.assign(R, { t: 0, play: false, sp, fol: true, st: null, last: 0 });
    $('rpT').textContent = (NOME[o.type] || o.type) + ' · ' + new Date(o.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); $('rpT').title = o.impl || '';
    $('rpFol').classList.add('on'); rpSpd(0); rpGrid();
    $('rpl').classList.add('on'); if (typeof sheet === 'function' && window._sh !== 0) { RP.sh = 1; sheet(0); }
    fitPts(o.track.map(q => [q[0], q[1]]));
    rpUpd(); replayPlay(true);
  }
  function rpSpd(d) { const i = Math.max(0, Math.min(SPEEDS.length - 1, SPEEDS.indexOf(RP.sp) + d)); RP.sp = SPEEDS[i]; $('rpSpdB').textContent = RP.sp + '×'; $('rpSm').disabled = i === 0; $('rpSp').disabled = i === SPEEDS.length - 1; }
  function replayClose() { if (!RP) return; RP.play = false; if (RP.sh && typeof sheet === 'function') sheet(1); RP = null; $('rpl').classList.remove('on'); draw(); }
  function replayPlay(on) { if (!RP) return; if (on && RP.t >= RP.end) RP.t = 0; RP.play = on; RP.last = performance.now(); $('rpPlay').textContent = on ? '❚❚ Pause' : '▶ Play'; if (on) requestAnimationFrame(rpLoop); }
  function rpLoop(now) {
    if (!RP || !RP.play) return;
    const dt = Math.min(250, now - RP.last); RP.last = now;
    RP.t += dt * RP.sp;
    if (RP.t >= RP.end) { RP.t = RP.end; replayPlay(false); }
    rpUpd(); requestAnimationFrame(rpLoop);
  }
  function rpUpd() {
    const R = RP, st = rpState(R, R.t); R.st = st;
    if (st.hdg != null) R.hdg = st.hdg;
    STATS.forEach(x => { const el = $('rpG').querySelector('[data-st="' + x[0] + '"]'); if (el) el.textContent = x[2](st); });
    if (document.activeElement !== $('rpBar')) $('rpBar').value = Math.round(R.t / Math.max(1, R.end) * 1000);
    if (R.fol && !P.size) { V.lng = st.pos[0]; V.lat = st.pos[1]; }
    draw();
  }
  function drawReplay(m) {
    const R = RP, o = R.o, st = R.st; if (!st) return;
    drawTrack(o, m, st.i, st.brk ? null : st.pos, true);
    if (window.G17rpRows) G17rpRows(o, m, st.i);
    const a = sp(o.track[0][0], o.track[0][1]);
    ctx.beginPath(); ctx.arc(a[0], a[1], 6, 0, 7); ctx.fillStyle = '#2ecc71'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    drawBadge(sp(st.pos[0], st.pos[1]), rpIcon(), o.color || COR[o.type] || '#2f80ff', R.hdg != null ? R.hdg : null, 17);
  }
  const rpIcon = () => S.meTrk && S.meTrk !== 'same' ? S.meTrk : (S.meTrk === 'same' && S.meIcon && S.meIcon !== 'ponto' ? S.meIcon : 'trator');
  $('rpPlay').onclick = () => replayPlay(!RP.play);
  $('rpStop').onclick = () => { if (!RP) return; replayPlay(false); RP.t = 0; rpUpd(); };
  $('rpX').onclick = replayClose;
  $('rpSm').onclick = () => rpSpd(-1); $('rpSp').onclick = () => rpSpd(1);
  $('rpFol').onclick = () => { RP.fol = !RP.fol; $('rpFol').classList.toggle('on', RP.fol); if (RP.fol) rpUpd(); };
  $('rpEye').onclick = () => { S.rpHide = !S.rpHide; save(); rpGrid(); rpUpd(); };
  $('rpCfg').onclick = statsDlg;
  $('rpVid').onclick = () => { if (RP) videoExport(RP); };
  $('rpBar').oninput = () => { if (!RP) return; RP.t = $('rpBar').value / 1000 * RP.end; rpUpd(); };
  cv.addEventListener('pointermove', () => { if (RP && RP.fol && P.size === 1 && G && G.mv) { RP.fol = false; $('rpFol').classList.remove('on'); } });
  async function statsDlg() {
    const r = await ask('Dados do percurso na tela e no vídeo', [{ k: 'hide', b: 1, l: 'Ocultar todos os dados', v: !!S.rpHide }].concat(STATS.map(x => ({ k: x[0], b: 1, l: x[1][0].toUpperCase() + x[1].slice(1), v: statOn(x[0]) }))));
    if (!r) return;
    S.rpHide = !!r.hide; S.rpStats = {}; STATS.forEach(x => S.rpStats[x[0]] = !!r[x[0]]); save();
    if (RP) { rpGrid(); rpUpd(); }
  }

  /* ---------- vídeo do percurso (salva no celular) ---------- */
  function loadBmp(blob) { return createImageBitmap(blob).catch(() => null); }
  async function tileBmp(u) {
    try { const b = await getTile(u); if (b) return await loadBmp(b); } catch (e) { }
    try { const r = await fetch(cbu(u), { mode: 'cors' }); if (r.ok) return await loadBmp(await r.blob()); } catch (e) { }
    return null;
  }
  async function svgBmp(svg, w, h) { // ícone como bitmap; se o navegador "sujar" o canvas, usa círculo simples
    try {
      const im = new Image(); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace(/width="(\d+)" height="(\d+)"/, 'width="' + w + '" height="' + h + '"'));
      await im.decode();
      const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(im, 0, 0, w, h); x.getImageData(0, 0, 1, 1);
      return c;
    } catch (e) { return null; }
  }
  function pickMime() {
    if (typeof MediaRecorder === 'undefined') return null;
    return ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || '';
  }
  async function videoExport(R) {
    const mime = pickMime(), cvTest = document.createElement('canvas');
    if (mime === null || !cvTest.captureStream) return toast('Este navegador não grava vídeo. Atualize o iOS (15 ou mais novo).');
    if (R.play) replayPlay(false);
    const opt = await ask('Salvar vídeo do percurso', [
      { k: 'f', l: 'Formato', s: [['v', 'Vertical 9:16 (status, stories)'], ['q', 'Quadrado 1:1'], ['h', 'Horizontal 16:9']], v: S.vidF || 'v' },
      { k: 'd', l: 'Duração', s: [['10', '10 segundos'], ['20', '20 segundos'], ['30', '30 segundos'], ['60', '1 minuto']], v: S.vidD || '20' },
      { k: 'm', l: 'Fundo', s: [['sat', 'Imagem de satélite'], ['none', 'Sem mapa (fundo escuro)']], v: S.vidM || 'sat' },
      { k: 'p', b: 1, l: 'Mostrar os piquetes', v: S.vidP !== false }], 'Gerar vídeo');
    if (!opt) return;
    S.vidF = opt.f; S.vidD = opt.d; S.vidM = opt.m; S.vidP = !!opt.p; save();
    const [CW, CH] = opt.f === 'v' ? [720, 1280] : opt.f === 'q' ? [960, 960] : [1280, 720];
    const o = R.o, on = S.rpHide ? [] : STATS.filter(x => statOn(x[0])), cols = Math.min(3, on.length || 1), rows = Math.ceil(on.length / cols);
    const topH = 96, botH = on.length ? 34 + rows * 74 : 30, A = { x: 24, y: topH, w: CW - 48, h: CH - topH - botH - 24 };
    // enquadramento
    const pts = o.track, w0 = pts.map(q => wp(q[0], q[1], 0)), xs = w0.map(q => q[0]), ys = w0.map(q => q[1]);
    const bx = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], bw = Math.max(1e-9, bx[2] - bx[0]), bh = Math.max(1e-9, bx[3] - bx[1]);
    const z = Math.min(19.5, Math.log2(Math.min(A.w * .86 / bw, A.h * .86 / bh))), Z = 2 ** z, cx = (bx[0] + bx[2]) / 2 * Z, cy = (bx[1] + bx[3]) / 2 * Z;
    const PJ = (lng, lat) => { const q = wp(lng, lat, z); return [q[0] - cx + A.x + A.w / 2, q[1] - cy + A.y + A.h / 2]; };
    const lat0 = (pts[0][1]), mppV = 156543.03392 * Math.cos(lat0 * Math.PI / 180) / Z;
    // overlay de progresso
    document.body.insertAdjacentHTML('beforeend', '<div id="vov"><div><b id="vovT">Preparando o mapa…</b><div class="vbar"><i id="vovB"></i></div><button id="vovX">Cancelar</button></div></div>');
    let cancel = false; $('vovX').onclick = () => cancel = true;
    const done = () => { const e = $('vov'); if (e) e.remove(); };
    try {
      // fundo (estático)
      const bg = document.createElement('canvas'); bg.width = CW; bg.height = CH; const g = bg.getContext('2d');
      const grd = g.createLinearGradient(0, 0, 0, CH); grd.addColorStop(0, '#13261b'); grd.addColorStop(1, '#0b1610'); g.fillStyle = grd; g.fillRect(0, 0, CW, CH);
      if (opt.m === 'sat') {
        const zi = Math.max(1, Math.min(Math.floor(z + .3), tz())), k = 2 ** (z - zi), n = 2 ** zi, ccx = cx / k, ccy = cy / k, t = TL.sat[0], jobs = [];
        const ox = A.x + A.w / 2, oy = A.y + A.h / 2;
        for (let ty = Math.floor((ccy - oy / k) / 256); ty <= Math.floor((ccy + (CH - oy) / k) / 256); ty++) for (let tx = Math.floor((ccx - ox / k) / 256); tx <= Math.floor((ccx + (CW - ox) / k) / 256); tx++) {
          if (ty < 0 || ty >= n) continue;
          const u = t.replace('{z}', zi).replace('{x}', ((tx % n) + n) % n).replace('{y}', ty);
          jobs.push(tileBmp(u).then(b => { if (b) g.drawImage(b, (tx * 256 - ccx) * k + ox, (ty * 256 - ccy) * k + oy, 256 * k + .7, 256 * k + .7); }));
        }
        await Promise.all(jobs);
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 0, CW, CH);
      }
      if (opt.p) S.paddocks.forEach(p => {
        if (p.hide) return; const s = p.c.map(q => PJ(q[0], q[1]));
        if (s.every(q => q[0] < 0 || q[0] > CW || q[1] < 0 || q[1] > CH)) return;
        g.beginPath(); s.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath();
        g.globalAlpha = .14; g.fillStyle = p.color || '#fff'; g.fill(); g.globalAlpha = 1; g.strokeStyle = p.color || '#fff'; g.lineWidth = 2.5; g.stroke();
        const c = s.reduce((a, q) => [a[0] + q[0] / s.length, a[1] + q[1] / s.length], [0, 0]); g.font = '600 20px system-ui'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.shadowColor = '#000'; g.shadowBlur = 5; g.fillText(p.name, c[0], c[1]); g.shadowBlur = 0;
      });
      // título
      g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, CW, topH);
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = '700 34px system-ui'; g.fillText(NOME[o.type] || o.type, 28, 46);
      g.font = '500 20px system-ui'; g.fillStyle = 'rgba(255,255,255,.75)';
      g.fillText([new Date(o.date).toLocaleDateString('pt-BR'), o.impl, pqNames(o)].filter(Boolean).join(' · ').slice(0, 64), 28, 76);
      g.textAlign = 'right'; g.font = '800 22px system-ui'; g.fillStyle = '#7fd6a2'; g.fillText('GLEBA', CW - 28, 46);
      const col = o.color || COR[o.type] || '#e5c317', icon = await svgBmp(glyphSvg(rpIcon(), col, 'badge'), 64, 64), ps = passesOf(o);
      if (cancel) return done();
      // gravação
      const c = document.createElement('canvas'); c.width = CW; c.height = CH; const x = c.getContext('2d');
      const stream = c.captureStream(30), chunks = [];
      const rec = new MediaRecorder(stream, Object.assign({ videoBitsPerSecond: 6e6 }, mime ? { mimeType: mime } : {}));
      rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
      const stopped = new Promise(r => rec.onstop = r);
      const D = +opt.d * 1000, HOLD = 1800, lw = Math.max(2.5, o.width / mppV);
      let hdg = null;
      const frame = p => {
        const st = rpState(R, p * R.end); if (st.hdg != null) hdg = st.hdg;
        x.drawImage(bg, 0, 0);
        x.save(); x.beginPath(); x.rect(0, topH, CW, CH - topH - botH); x.clip();
        x.lineCap = 'butt'; x.lineJoin = 'round'; x.strokeStyle = col; x.lineWidth = lw; x.globalAlpha = S.ovA || .45;
        for (const [a, b] of ps) {
          if (a > st.i) break; const zz = Math.min(b, st.i);
          x.beginPath(); for (let i = a; i <= zz; i++) { const q = PJ(pts[i][0], pts[i][1]); i === a ? x.moveTo(q[0], q[1]) : x.lineTo(q[0], q[1]); }
          if (!st.brk && b > st.i) { const q = PJ(st.pos[0], st.pos[1]); x.lineTo(q[0], q[1]); } x.stroke();
        }
        x.globalAlpha = 1;
        const s0 = PJ(pts[0][0], pts[0][1]); x.beginPath(); x.arc(s0[0], s0[1], 8, 0, 7); x.fillStyle = '#2ecc71'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke();
        const s = PJ(st.pos[0], st.pos[1]), r = 26;
        if (hdg != null) { const a = (hdg - 90) * Math.PI / 180, hx = s[0] + Math.cos(a) * (r + 7), hy = s[1] + Math.sin(a) * (r + 7); x.beginPath(); x.moveTo(hx + Math.cos(a) * 12, hy + Math.sin(a) * 12); x.lineTo(hx + Math.cos(a + 2.2) * 9, hy + Math.sin(a + 2.2) * 9); x.lineTo(hx + Math.cos(a - 2.2) * 9, hy + Math.sin(a - 2.2) * 9); x.closePath(); x.fillStyle = col; x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.stroke(); }
        x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 10;
        if (icon) x.drawImage(icon, s[0] - r, s[1] - r, r * 2, r * 2); else { x.beginPath(); x.arc(s[0], s[1], r * .6, 0, 7); x.fillStyle = col; x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke(); }
        x.shadowBlur = 0; x.restore();
        // dados
        const y0 = CH - botH;
        x.fillStyle = 'rgba(8,16,11,.86)'; x.fillRect(0, y0, CW, botH);
        x.fillStyle = '#2b4a37'; x.fillRect(0, y0, CW, 6); x.fillStyle = '#4fc08a'; x.fillRect(0, y0, CW * p, 6);
        on.forEach((sx, i) => {
          const cw = CW / cols, cx2 = (i % cols) * cw + cw / 2, cy2 = y0 + 30 + Math.floor(i / cols) * 74;
          x.textAlign = 'center'; x.fillStyle = '#fff'; x.font = '700 34px system-ui'; x.fillText(sx[2](st), cx2, cy2 + 30);
          x.fillStyle = 'rgba(255,255,255,.65)'; x.font = '500 17px system-ui'; x.fillText(sx[1], cx2, cy2 + 54);
        });
      };
      frame(0); rec.start(250);
      $('vovT').textContent = 'Gravando o vídeo…';
      const t0 = performance.now();
      await new Promise(res => {
        const step = now => {
          if (cancel) return res();
          const el = now - t0, p = Math.min(1, el / D);
          frame(p); $('vovB').style.width = Math.min(100, el / (D + HOLD) * 100) + '%';
          if (el < D + HOLD) requestAnimationFrame(step); else res();
        };
        requestAnimationFrame(step);
      });
      rec.stop(); await stopped; stream.getTracks().forEach(t => t.stop());
      done();
      if (cancel) return toast('Vídeo cancelado.');
      const type = (rec.mimeType || mime || 'video/webm').split(';')[0], ext = type.includes('mp4') ? 'mp4' : 'webm';
      const file = new File([new Blob(chunks, { type })], 'gleba-' + (NOME[o.type] || 'servico').toLowerCase().replace(/[^a-z]+/g, '') + '-' + new Date(o.date).toISOString().slice(0, 10) + '.' + ext, { type });
      videoReady(file);
    } catch (e) { console.error(e); done(); toast('Não consegui gerar o vídeo: ' + (e.message || e)); }
  }
  function videoReady(file) {
    const url = URL.createObjectURL(file), share = navigator.canShare && navigator.canShare({ files: [file] });
    vdlg('<h2>Vídeo pronto</h2><video src="' + url + '" controls playsinline muted style="width:100%;max-height:50vh;border-radius:12px;background:#000"></video>' +
      '<p style="color:var(--mut);font-size:13px">' + (share ? 'Toque em “Salvar no celular” e escolha <b>Salvar Vídeo</b> para ir para a galeria/Fotos.' : 'Toque em “Baixar” para salvar o arquivo.') + '</p>' +
      '<div class="row">' + (share ? '<button type="button" class="btn pri" data-sh>📥 Salvar no celular</button>' : '') + '<a class="btn' + (share ? '' : ' pri') + '" href="' + url + '" download="' + file.name + '">Baixar</a></div><div class="row"><button type="button" class="btn" data-x>Fechar</button></div>', (d, fin) => {
        d.querySelector('[data-x]').onclick = () => fin(null);
        const b = d.querySelector('[data-sh]'); if (b) b.onclick = () => navigator.share({ files: [file], title: 'Percurso Gleba' }).catch(() => { });
      }).then(() => setTimeout(() => URL.revokeObjectURL(url), 60000));
  }

  /* =========================================================
     8. TELA PRETA durante a gravação (economiza bateria, mantém o GPS)
     ========================================================= */
  document.body.insertAdjacentHTML('beforeend', '<div id="blk"><div class="bt">● Gravando</div><div class="bv" id="blkA">0,00 ha</div><div class="bs" id="blkS"></div><div class="bh">Toque duas vezes para voltar</div></div>');
  let blkTap = 0;
  $('blk').addEventListener('click', () => { const n = Date.now(); if (n - blkTap < 400) blackOff(); blkTap = n; });
  function blackOn() { $('blk').classList.add('on'); blackUpd(); toast('Tela preta: o GPS continua gravando. Não bloqueie o celular.'); }
  function blackOff() { $('blk').classList.remove('on'); }
  function blackUpd() { if (!T || !$('blk').classList.contains('on')) return; $('blkA').textContent = fmt(T.area / 1e4) + ' ha'; $('blkS').textContent = (T.pause ? 'Pausado · ' : '') + fmt(T.areaT / 1e4) + ' ha total · ' + $('hTime').textContent + (GPS.accRaw != null ? ' · ±' + Math.round(GPS.accRaw) + ' m' : ''); }

  /* =========================================================
     9. MEDIÇÕES SALVAS
     ========================================================= */
  /* ---------- régua com fechamento: tocar no ponto inicial fecha a medida ---------- */
  const _legs = legs;
  legs = function (x) { const L = _legs(MS && MS.closed ? null : x); if (MS && MS.closed && MS.m.length >= 3) L.push(legOf(MS.m[MS.m.length - 1], MS.m[0])); return L; };
  const nearFirst = (x, y) => { if (!MS || MS.closed || MS.m.length < 3) return false; const s = sp(MS.m[0].g[0], MS.m[0].g[1]); return Math.hypot(s[0] - x, s[1] - y) < 26; };
  function measClose(on) { if (!MS) return; if (on && MS.m.length < 3) return toast('Marque pelo menos 3 pontos para fechar.'); MS.closed = !!on; MS.cand = null; MS.snap = null; hudUpd(1); draw(); if (on) toast('Medida fechada: perímetro e área prontos.'); }
  measTap = function (x, y) {
    if (!MS) return;
    if (MS.closed) return toast('A medida está fechada. Toque em “Reabrir” ou “Nova”.');
    if (nearFirst(x, y)) return measClose(true);
    const m = MS.m;
    if (m.length) { const l = sp(m[m.length - 1].g[0], m[m.length - 1].g[1]); if (Math.hypot(l[0] - x, l[1] - y) < 12) return; }
    const s = snapAt(x, y);
    m.push(s ? { g: s.g, sh: s.sh, e: s.e, t: s.t } : { g: ll(x, y) });
    cdShow(m[m.length - 1].g); hudUpd(1); draw();
  };
  // painel compacto na parte de baixo do mapa: resultado em destaque + botões
  let MORE = false;
  hudMeas = function () {
    if (MS.m.length < 3) MS.closed = false;
    const m = MS.m, cl = !!MS.closed, B = (a, t, c) => '<button data-ma="' + a + '"' + (c ? ' class="' + c + '"' : '') + '>' + t + '</button>';
    let q = '', hint = '', det = '';
    if (!m.length) { q = 'Toque no mapa para marcar o <b class="gi">início</b>'; hint = 'Em uma linha ou contorno o ponto gruda e a medida segue o traçado.'; }
    else if (m.length === 1) { q = MS.cand ? 'Até o cursor: <b>' + fmtD(legOf(m[0], MS.cand).len) + '</b>' : 'Marque o próximo ponto'; }
    else {
      const L = legs(), tot = L.reduce((a, l) => a + l.len, 0), sg = L.flatMap(l => { const o = []; for (let i = 1; i < l.p.length; i++) o.push(dist(l.p[i - 1], l.p[i])); return o; }), last = L[L.length - 1];
      if (cl) { const poly = []; L.forEach((l, i) => l.p.forEach((z, j) => { if (j || !i) poly.push(z); })); q = 'Perímetro <b>' + fmtD(tot) + '</b> · Área <b class="gi">' + ha(pArea(poly)) + '</b>'; }
      else { q = 'Distância <b>' + fmtD(tot) + '</b>'; hint = 'Reta <b class="gi">I</b> → <b class="ri">F</b>: ' + fmtD(dist(m[0].g, m[m.length - 1].g)) + (last.alt ? ' · outro sentido ' + fmtD(last.alt.len) : '') + (m.length >= 3 ? ' · toque no <b class="gi">I</b> para fechar' : ''); }
      det = '<div class="mh">Lados (' + sg.length + '): ' + (sg.length <= 12 ? sg.map(x => fmt(x, 1)).join(' · ') + ' m' : 'veja no mapa') + '</div>';
    }
    const row1 = '<div class="mbx">' + B('undo', cl ? '↺ Reabrir' : '↶ Desfazer') + (!cl && m.length >= 3 ? B('close14', '⬠ Fechar', 'hi') : '') + (m.length >= 2 ? B('save14', '💾 Salvar', 'ok') : '') + B('more14', MORE ? '▾ Menos' : '⋯ Mais') + B('exit', '✕', 'x') + '</div>';
    const row2 = MORE ? det + '<div class="mbx">' + (cl ? '' : B('gps', '📍 Minha posição') + B('coord', '⌨ Coordenadas') + B('sv', '★ Salvas')) + B('new', 'Nova medida') + '</div>' : '';
    return '<div class="mq">' + q + '</div>' + (hint ? '<div class="mh">' + hint + '</div>' : '') + row1 + row2;
  };
  const _ms14 = measStart;
  measStart = function () { MORE = false; _ms14(); if (MS) { $('mhud').classList.add('cmp'); hudUpd(1); toast('Régua: toque no mapa para medir.'); } };
  $('mhud').addEventListener('click', e => {
    const b = e.target.closest('[data-ma]'); if (!b || !MS) return;
    const a = b.dataset.ma;
    if (a === 'save14') { e.stopPropagation(); measSave(); }
    else if (a === 'close14') { e.stopPropagation(); measClose(true); }
    else if (a === 'undo' && MS.closed) { e.stopPropagation(); measClose(false); }
    else if (a === 'more14') { e.stopPropagation(); MORE = !MORE; hudUpd(1); }
    else if (a === 'new') { MS.closed = false; MORE = false; }
  }, true);
  // desenho da régua: início verde, fim vermelho, pontos do meio menores
  const _dm = drawMeas;
  drawMeas = function () {
    if (!(mode === 'meas' && MS)) return _dm();
    const keep = MS.m, cl = !!MS.closed, cd = cl ? null : (MS.m.length ? MS.cand : null);
    ctx.save(); ctx.textAlign = 'center';
    const L = legs(cd);
    if (cl && L.length) { const poly = []; L.forEach((l, i) => l.p.forEach((q, j) => { if (j || !i) poly.push(q); })); path(poly); ctx.closePath(); ctx.fillStyle = 'rgba(0,229,255,.16)'; ctx.fill(); }
    L.forEach((l, i) => {
      const live = cd && i === L.length - 1;
      if (l.alt && !cl) { ctx.setLineDash([6, 6]); ctx.strokeStyle = '#ff9800'; ctx.lineWidth = 3; ctx.globalAlpha = .85; path(l.alt.p); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; lbl('outro sentido ' + fmtD(l.alt.len), midPt(l.alt.p), '#ffb74d', 0); }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 7; path(l.p); ctx.stroke();
      ctx.strokeStyle = live ? '#9be7ff' : '#00b8d4'; ctx.lineWidth = 4; path(l.p); ctx.stroke(); ctx.lineCap = 'butt';
      if (l.p.length > 2) segL(l.p, 0, '#fff'); lbl(fmtD(l.len), midPt(l.p), '#00e5ff', l.p.length > 2 ? 18 : -4, 1);
    });
    if (!cl && L.length && (L.length > 1 || L[0].p.length > 2)) { const a = keep[0].g, b = (cd || keep[keep.length - 1]).g; ctx.setLineDash([2, 6]); ctx.strokeStyle = '#ffd54f'; ctx.lineWidth = 2.5; path([a, b]); ctx.stroke(); ctx.setLineDash([]); lbl('reta ' + fmtD(dist(a, b)), [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], '#ffd54f', -22); }
    const n = keep.length, hover = !cl && n >= 3 && MS.cand && (() => { const s = sp(keep[0].g[0], keep[0].g[1]), c = sp(MS.cand.g[0], MS.cand.g[1]); return Math.hypot(s[0] - c[0], s[1] - c[1]) < 26; })();
    keep.forEach((m, i) => {
      const s = sp(m.g[0], m.g[1]), first = i === 0, lastP = i === n - 1 && n > 1 && !cl;
      if (first || lastP) {
        if (first && (hover || (n >= 3 && !cl))) { ctx.beginPath(); ctx.arc(s[0], s[1], hover ? 20 : 16, 0, 7); ctx.strokeStyle = 'rgba(74,222,128,' + (hover ? '.95' : '.55') + ')'; ctx.lineWidth = 3; ctx.stroke(); }
        ctx.beginPath(); ctx.arc(s[0], s[1], 11, 0, 7); ctx.fillStyle = first ? '#22c55e' : '#ef4444'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = '800 11px system-ui'; ctx.fillText(first ? 'I' : 'F', s[0], s[1] + 4);
        if (first && hover) lbl('toque para fechar', [m.g[0], m.g[1]], '#4ade80', -26, 1);
      } else {
        ctx.beginPath(); ctx.arc(s[0], s[1], 7, 0, 7); ctx.fillStyle = m.sh ? '#00b8d4' : '#ffd54f'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
        ctx.fillStyle = '#000'; ctx.font = '700 9px system-ui'; ctx.fillText(i + 1, s[0], s[1] + 3);
      }
    });
    if (MS.snap && !cl) { const s = sp(MS.snap.g[0], MS.snap.g[1]); ctx.beginPath(); ctx.arc(s[0], s[1], 12, 0, 7); ctx.lineWidth = 2.5; ctx.strokeStyle = '#ff9800'; ctx.stroke(); }
    ctx.restore(); hudUpd(); if (!LXY && !LG) cdShow([V.lng, V.lat], 0, 1);
  };
  async function measSave() {
    const L = legs(); if (!L.length) return toast('Marque ao menos 2 pontos.');
    const p = []; L.forEach((l, i) => l.p.forEach((q, j) => { if (i > 0 && j === 0) return; p.push([q[0], q[1]]); }));
    const len = L.reduce((a, l) => a + l.len, 0), mk = MS.m.map(q => [q.g[0], q.g[1]]), closed = !!MS.closed, area = closed ? pArea(p) : 0;
    const r = await ask('Salvar medida (' + (closed ? 'perímetro ' : '') + fmtD(len) + (area ? ' · ' + ha(area) : '') + ')', [{ k: 'n', l: 'Nome', v: 'Medida ' + (S.meas.length + 1) }, { k: 'obs', l: 'Observação', t: 1, v: '' }], 'Salvar');
    if (!r) return;
    S.meas.push({ id: uid(), name: r.n.trim() || 'Medida', obs: r.obs, p, mk, len, area, closed, date: Date.now() }); save(); render(); toast('Medida salva em Itens do mapa › Medições.');
  }
  function drawSavedMeas() {
    if (S.lay.me === false || !S.meas.length) return;
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    S.meas.forEach(x => {
      if (x.hide || x.p.length < 2) return;
      if (x.closed) { path(x.p); ctx.closePath(); ctx.fillStyle = 'rgba(0,229,255,.14)'; ctx.fill(); }
      path(x.p); ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 5; ctx.stroke();
      ctx.setLineDash([8, 6]); path(x.p); ctx.strokeStyle = '#00e5ff'; ctx.lineWidth = 3; ctx.stroke(); ctx.setLineDash([]);
      x.mk.forEach(q => { const s = sp(q[0], q[1]); ctx.beginPath(); ctx.arc(s[0], s[1], 5, 0, 7); ctx.fillStyle = '#00e5ff'; ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); });
      if (IK > .45) { const mid = midPt(x.p); lbl(x.name + ' · ' + fmtD(x.len) + (x.area ? ' · ' + ha(x.area) : ''), mid, '#00e5ff', -8, 1); }
    });
    ctx.restore();
  }
  function renderMeas() {
    const L = $('lMe'); if (!L) return;
    L.innerHTML = S.meas.map(x => '<div class="li"><span style="font-size:20px">📏</span><div class="t"><b>' + esc(x.name) + '</b><small>' + fmtD(x.len) + (x.closed ? ' perímetro' : '') + (x.area ? ' · área ' + ha(x.area) : '') + ' · ' + new Date(x.date).toLocaleDateString('pt-BR') + (x.obs ? ' · ' + esc(x.obs) : '') + '</small></div><div class="acts"><button class="btn s" data-mev="' + x.id + '">Ver</button><button class="btn s" data-mer="' + x.id + '">Abrir na régua</button><button class="btn s" data-meh="' + x.id + '">' + (x.hide ? 'Mostrar' : 'Ocultar') + '</button><button class="btn s" data-men="' + x.id + '">Nome</button><button class="btn s dn" data-mex="' + x.id + '">Excluir</button></div></div>').join('') || '<div class="empty">Nenhuma medição salva. Na régua, toque em “Salvar esta medida”.</div>';
  }
  document.body.addEventListener('click', async e => {
    const b = e.target.closest('[data-mev],[data-mer],[data-meh],[data-men],[data-mex]'); if (!b) return;
    const d = b.dataset, x = S.meas.find(q => q.id === (d.mev || d.mer || d.meh || d.men || d.mex)); if (!x) return;
    if (d.mev) fitPts(x.p);
    if (d.mer) { measStart(); if (MS) { x.mk.forEach(g => MS.m.push({ g: g.slice() })); MS.closed = !!x.closed && MS.m.length >= 3; fitPts(x.p); hudUpd(1); draw(); } }
    if (d.meh) { x.hide = !x.hide; save(); render(); }
    if (d.men) { const r = await ask('Renomear medida', [{ k: 'n', l: 'Nome', v: x.name }, { k: 'o', l: 'Observação', t: 1, v: x.obs || '' }]); if (r && r.n.trim()) { x.name = r.n.trim(); x.obs = r.o; save(); render(); } }
    if (d.mex && confirm('Excluir “' + x.name + '”?')) { UND = JSON.stringify(S); S.meas = S.meas.filter(q => q !== x); save(); render(); }
  });
  if ($('lRt')) $('lRt').insertAdjacentHTML('afterend', '<h3>Medições</h3><div id="lMe"></div>');

  /* =========================================================
     10. FERRAMENTAS: barra lateral, botão Criar e camadas
     ========================================================= */
  const UI = {
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    loc: '<circle cx="12" cy="12" r="3.2" fill="currentColor"/><circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 12.5l9 5 9-5"/><path d="M3 17l9 5 9-5"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    ruler: '<path d="M3 16.5L16.5 3 21 7.5 7.5 21z"/><path d="M7 12.5l2 2M9.8 9.7l1.4 1.4M12.6 6.9l2 2M15.4 4.1l1.4 1.4"/>',
    panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 14h18"/>',
    poly: '<path d="M4.5 8l7.5-4.5 7.5 5-2 11H6.5z"/><circle cx="4.5" cy="8" r="1.6" fill="currentColor"/><circle cx="12" cy="3.5" r="1.6" fill="currentColor"/><circle cx="19.5" cy="8.5" r="1.6" fill="currentColor"/>',
    house: '<path d="M3 11l9-7 9 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>',
    terra: '<path d="M3 6.5l6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/>',
    restr: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
    line: '<path d="M2.5 15c3-6 5.5-6 8 0s5.5 6 11 -3"/>',
    rline: '<path d="M2.5 15c3-6 5.5-6 8 0s5.5 6 11 -3"/><path d="M5 5l14 14"/>',
    pin: '<path d="M12 21.5s-7-7.4-7-12.2a7 7 0 0 1 14 0c0 4.8-7 12.2-7 12.2z"/><circle cx="12" cy="9.3" r="2.5"/>',
    walk: '<circle cx="13" cy="4" r="2"/><path d="M10 21l2.5-6 2.5 2.5V21M8 12l2.5-4.5h3.5l2 4 2.5 1M12.5 15l-1.5-4"/>',
    route: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h7.5a3.5 3.5 0 0 0 0-7h-7a3.5 3.5 0 0 1 0-7H16"/>',
    select: '<rect x="3.5" y="3.5" width="17" height="17" rx="1.5" stroke-dasharray="3 2.6"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
    tractor: '<circle cx="7" cy="16.5" r="4"/><circle cx="18" cy="18" r="2.5"/><path d="M4 12V4.5h6l1 6.5h7.5a2 2 0 0 1 2 2V16M11 11H7.5"/>',
    sprink: '<path d="M12 13v8M8 21h8"/><circle cx="12" cy="12" r="1.8"/><path d="M7.5 9a6.3 6.3 0 0 1 9 0M4.6 6a10.4 10.4 0 0 1 14.8 0"/>',
    coord: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'
  };
  const ui = (k, sz) => '<svg viewBox="0 0 24 24" width="' + (sz || 22) + '" height="' + (sz || 22) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + UI[k] + '</svg>';
  document.getElementById('mapw').insertAdjacentHTML('beforeend',
    '<div id="rail"><button data-r="layers" title="Camadas e tipo de mapa">' + ui('layers') + '</button><span class="sep zb"></span><button data-r="zi" class="zb" title="Aproximar">' + ui('plus') + '</button><button data-r="zo" class="zb" title="Afastar">' + ui('minus') + '</button><span class="sep"></span><button data-r="loc" id="rLoc" title="Minha posição">' + ui('loc') + '</button><button data-r="fit" title="Ver tudo">' + ui('fit') + '</button><button data-r="ruler" id="rRul" title="Régua">' + ui('ruler') + '</button><button data-r="panel" title="Mostrar/ocultar o painel">' + ui('panel') + '</button></div>' +
    '<button id="fabC" title="Criar">' + ui('plus', 26) + '<span>Criar</span></button>' +
    '<div id="mchip"><span id="mcT"></span><button id="mcX" title="Sair da ferramenta">✕</button></div>' +
    '<div id="lpop"></div>');
  const RA = { zi: () => $('bZi').click(), zo: () => $('bZo').click(), loc: () => $('bLoc').click(), fit: () => $('bFit').click(), ruler: () => useTool(mode === 'meas' ? 'nav' : 'd'), panel: () => $('bExp').click(), layers: () => lpopToggle() };
  $('rail').onclick = e => { const b = e.target.closest('[data-r]'); if (b) RA[b.dataset.r](); };

  let TILES = [
    ['Áreas', [['poly', 'Piquete', () => useTool('p')], ['house', 'Estrutura', () => useTool('e')], ['terra', 'Terra / fazenda', () => useTool('t')], ['restr', 'Área restrita', () => useTool('r')]]],
    ['Linhas', [['line', 'Tubulação / fiação', () => useTool('l')], ['sprink', 'Linha de aspersores', () => useTool('a')], ['rline', 'Linha restrita', () => useTool('rl')]]],
    ['Pontos', [['pin', 'Marcador', () => useTool('m')], ['star', 'Salvar minha posição', () => $('bCoGps').click()], ['coord', 'Salvar ponto do mapa', () => $('bCoMap').click()]]],
    ['GPS e medição', [['tractor', 'Serviço do trator', () => { tabGo('trk'); }], ['route', 'Gravar percurso', () => rtStart()], ['walk', 'Demarcar andando', () => useTool('w')], ['ruler', 'Régua', () => useTool('d')], ['select', 'Selecionar vários', () => useTool('s')]]]
  ];
  document.body.insertAdjacentHTML('beforeend', '<dialog id="csheet"><div class="ch"><b>Criar</b><button type="button" id="csX">✕</button></div>' + TILES.map((g, gi) => '<h4>' + g[0] + '</h4><div class="ctg">' + g[1].map((t, ti) => '<button type="button" data-ct="' + gi + ':' + ti + '">' + ui(t[0], 26) + '<span>' + t[1] + '</span></button>').join('') + '</div>').join('') + '</dialog>');
  $('fabC').onclick = () => { if (T) return toast('Finalize a gravação antes.'); $('csheet').showModal(); };
  $('csX').onclick = () => $('csheet').close();
  $('csheet').onclick = e => { if (e.target === $('csheet')) return $('csheet').close(); const b = e.target.closest('[data-ct]'); if (!b) return; const [g, t] = b.dataset.ct.split(':').map(Number); $('csheet').close(); setTimeout(() => TILES[g][1][t][2](), 60); };
  function tabGo(t) { const b = document.querySelector('.tabs button[data-t="' + t + '"]'); if (b && !b.classList.contains('on')) b.click(); if (typeof sheet === 'function' && window._sh === 0) sheet(1); }

  const LAYK = [['p', 'Piquetes'], ['e', 'Estruturas'], ['m', 'Marcadores'], ['l', 'Linhas'], ['o', 'Serviços do trator'], ['r', 'Restrições'], ['me', 'Medições salvas']];
  let lpopHtml = function () {
    return '<div class="lh"><b>Mapa</b><button data-lp="x">✕</button></div><div class="seg">' + [['sat', 'Satélite'], ['hyb', 'Híbrido'], ['osm', 'Mapa']].map(b => '<button data-lp="bm:' + b[0] + '" class="' + (bm === b[0] ? 'on' : '') + '">' + b[1] + '</button>').join('') + '</div>' +
      '<div class="lh2">Mostrar no mapa</div><div class="chips">' + LAYK.map(k => '<div class="chip ' + (S.lay[k[0]] === false ? 'off' : '') + '" data-lp="lay:' + k[0] + '">' + k[1] + '</div>').join('') + '<div class="chip ' + (S.dimAll ? '' : 'off') + '" data-lp="dim">Medidas dos lados</div></div>' +
      '<div class="lh2">Sobreposição do trajeto</div><div class="seg">' + [[.3, 'Clara'], [.4, 'Média'], [.55, 'Forte']].map(v => '<button data-lp="ov:' + v[0] + '" class="' + ((S.ovA || .4) === v[0] ? 'on' : '') + '">' + v[1] + '</button>').join('') + '</div>' +
      '<div class="lb"><button data-lp="me">🎨 Ícone da minha posição</button><button data-lp="gps">🛰 ' + (S.gpsAuto === false ? 'Ligar' : 'Não ligar') + ' o GPS ao abrir</button><button data-lp="perm">🔓 Parar de pedir a localização</button><button data-lp="gry">🩹 Imagem cinza ou borrada</button></div>';
  }
  function lpopToggle(f) { const p = $('lpop'), on = f != null ? f : !p.classList.contains('on'); p.classList.toggle('on', on); if (on) p.innerHTML = lpopHtml(); }
  $('lpop').onclick = e => {
    const b = e.target.closest('[data-lp]'); if (!b) return; const [a, v] = b.dataset.lp.split(':');
    if (a === 'x') return lpopToggle(false);
    if (a === 'bm') document.querySelector('#bm [data-b="' + v + '"]').click();
    if (a === 'lay') { S.lay[v] = S.lay[v] === false; save(); render(); }
    if (a === 'dim') { S.dimAll = !S.dimAll; save(); render(); }
    if (a === 'ov') { S.ovA = +v; save(); }
    if (a === 'me') { lpopToggle(false); return meDlg(); }
    if (a === 'gps') { S.gpsAuto = S.gpsAuto === false; save(); if (S.gpsAuto) gpsAuto(); }
    if (a === 'perm') { lpopToggle(false); return permHelp(true); }
    if (a === 'gry') { lpopToggle(false); return $('bGry').click(); }
    draw(); $('lpop').innerHTML = lpopHtml();
  };

  const KN = { p: 'Novo piquete', e: 'Nova estrutura', l: 'Nova linha', a: 'Linha de aspersores', r: 'Área restrita', rl: 'Linha restrita', t: 'Terra / fazenda' };
  function chipUpd() {
    let t = '';
    if (mode === 'poly') t = (KN[drawKind] || 'Desenho') + (WK ? ' · andando com GPS' : ' · toque nos pontos');
    else if (mode === 'point') t = 'Novo marcador · toque no mapa';
    else if (mode === 'meas') t = 'Régua';
    else if (mode === 'sel') t = 'Selecionar';
    else if (mode === 'shift') t = 'Mover / alinhar';
    else if (mode === 'edit') t = 'Editando forma';
    else if (mode === 'mvpt') t = 'Movendo marcador';
    if (window.G15chip) { const r = G15chip(t); if (r != null) t = r; }
    const on = !!t && !T;
    $('mchip').classList.toggle('on', on); if (on) $('mcT').textContent = t;
    window.BANY = on ? 54 : 12;
    $('rRul').classList.toggle('on', mode === 'meas'); $('rLoc').classList.toggle('on', !!GPS.fol); $('rLoc').classList.toggle('live', GPS.id != null);
    const rec = !!(T || RP), mh = $('mhud').style.display === 'block'; $('mhud').classList.toggle('cmp', mode === 'meas'); $('live').style.visibility = rec || mh ? 'hidden' : ''; $('coord').style.visibility = rec || mode === 'meas' ? 'hidden' : '';
    const busy = ['dbar', 'sbar', 'hud', 'rhud', 'rpl'].some(id => { const el = $(id); return el && el.offsetParent; }) || !!t;
    $('fabC').classList.toggle('hide', busy);
  }
  $('mcX').onclick = () => { if (mode === 'sel') $('bSel').click(); else useTool('nav'); };
  setInterval(chipUpd, 300);

  /* ---------- organização do painel lateral ---------- */
  {
    // a lista de ferramentas do painel continua, mas com o mesmo visual do botão Criar
    const g = document.querySelector('#s-map details.grp');
    if (g) { g.querySelector('summary').textContent = '➕ Criar (também no botão verde do mapa)'; g.open = false; }
    const dataBox = $('bBk') && $('bBk').parentNode;
    if (dataBox) dataBox.insertAdjacentHTML('afterend', '<div class="row"><button class="btn" id="bBkA">↺ Restaurar backup automático</button></div>');
    if ($('bBkA')) $('bBkA').onclick = bkRestore;
  }

  /* =========================================================
     11. CSS
     ========================================================= */
  css(`
#tbar,#bm,#mapw>.fab{display:none!important}
#rail{position:absolute;right:10px;top:10px;z-index:6;display:flex;flex-direction:column;gap:6px;background:rgba(16,24,19,.86);border-radius:14px;padding:6px;box-shadow:0 2px 10px #0007;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
#rail button{width:42px;height:42px;border:0;border-radius:10px;background:transparent;color:#fff;display:flex;align-items:center;justify-content:center;padding:0}
#rail button:active{background:#ffffff22}#rail button.on{background:var(--ac);color:#fff}#rail button.live{color:#7dc4ff}#rail button.on.live{color:#fff}
#rail .sep{height:1px;background:#ffffff26;margin:0 6px}
@media(pointer:coarse){#rail .zb{display:none}}
#hud{z-index:8!important}
#fabC{position:absolute;right:12px;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:6;height:54px;padding:0 18px 0 14px;border:0;border-radius:27px;background:var(--ac);color:#fff;font-weight:700;font-size:15px;display:flex;align-items:center;gap:6px;box-shadow:0 4px 14px #0008}
#fabC.hide{display:none}
#mchip{position:absolute;left:10px;top:10px;right:72px;z-index:6;display:none;align-items:center;gap:8px}
#mchip.on{display:flex}#mchip #mcT{background:rgba(16,24,19,.9);color:#fff;font-weight:700;padding:10px 14px;border-radius:12px;box-shadow:0 2px 8px #0007;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#mchip button{flex:none;width:40px;height:40px;border:0;border-radius:12px;background:#ff5a4d;color:#fff;font-weight:800;box-shadow:0 2px 8px #0007}
#mhud{top:62px!important}#live{max-width:calc(100% - 90px)!important}
#lpop{position:absolute;right:66px;top:10px;z-index:7;display:none;width:min(300px,calc(100% - 86px));max-height:calc(100% - 20px);overflow:auto;background:var(--pn);color:var(--ink);border-radius:14px;padding:12px;box-shadow:0 6px 20px #0009}
#lpop.on{display:block}#lpop .lh{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}#lpop .lh button{border:0;background:none;font-size:18px;color:var(--mut)}
#lpop .lh2{font-size:12px;color:var(--mut);margin:10px 0 6px;font-weight:600}
#lpop .seg{display:flex;background:var(--bg);border-radius:10px;padding:3px;gap:3px}#lpop .seg button{flex:1;border:0;background:none;padding:8px 4px;border-radius:8px;font-weight:600;color:var(--mut)}#lpop .seg button.on{background:var(--ac);color:#fff}
#lpop .lb{display:grid;gap:6px;margin-top:12px}#lpop .lb button{border:1px solid var(--ln);background:var(--pn);border-radius:10px;padding:10px;text-align:left;font-weight:600}
#csheet{padding:14px 14px calc(14px + env(safe-area-inset-bottom,0px));width:min(560px,100vw);max-width:100vw;margin:auto auto 0;border-radius:18px 18px 0 0}
#csheet .ch{display:flex;justify-content:space-between;align-items:center}#csheet .ch b{font-size:18px}#csheet .ch button{border:0;background:var(--bg);width:36px;height:36px;border-radius:18px;font-size:16px;color:var(--ink)}
#csheet h4{margin:14px 0 8px;font-size:12px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}
.ctg{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.ctg button{border:1px solid var(--ln);background:var(--pn);color:var(--ink);border-radius:14px;padding:12px 4px 10px;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;font-weight:600;line-height:1.15;min-height:82px}
.ctg button svg{color:var(--ac)}.ctg button:active{background:var(--ac2)}
@media(max-width:380px){.ctg{grid-template-columns:repeat(3,1fr)}}
#vdlg{width:min(94vw,460px)}#vdlg p,#vdlg li{font-size:14px}
.mkg{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:6px;margin-bottom:10px;max-height:46vh;overflow:auto;padding:2px}
.mkb{border:2px solid var(--ln);background:var(--pn);color:var(--ink);border-radius:12px;padding:8px 4px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:11px;line-height:1.15;font-weight:600}
.mkb svg{width:38px;height:38px}.mkb.on{border-color:var(--ac);background:var(--ac2)}
.sw{display:flex;gap:8px;flex-wrap:wrap}.sw button{width:34px;height:34px;border-radius:17px;border:2px solid var(--ln)}.sw button.on{outline:3px solid var(--ac);outline-offset:2px}
label.ck{display:flex;gap:8px;align-items:center;color:var(--ink);font-size:14px;margin-top:8px}label.ck input{width:auto}
.ico{display:inline-block;flex:none}.ico svg{width:100%;height:100%}.lico{display:flex}
#hud .rec{gap:6px}#hud .hb{display:flex;gap:6px}#hud .hb button{background:#ffffff26;border:0;color:#fff;border-radius:8px;padding:8px 10px;font-weight:700}#hud #bStop{background:#ff5a4d}
#mhud.cmp{top:auto!important;left:10px!important;right:10px!important;bottom:calc(10px + env(safe-area-inset-bottom,0px))!important;max-width:none!important;border-radius:14px;padding:10px 12px 12px}
#mhud.cmp .mmin{display:none}#mhud.cmp.min>div{display:block}
#mhud .mq{font-size:15px;line-height:1.3}#mhud .mq b{font-size:19px;color:#00e5ff}#mhud .mq b.gi,#mhud .mh b.gi{color:#4ade80}#mhud .mh b.ri{color:#f87171}
#mhud .mh{font-size:12px;opacity:.85;margin-top:3px;line-height:1.35}#mhud .mh b{font-size:12px}
#mhud .mbx{display:flex;gap:6px;margin-top:9px}#mhud .mbx button{flex:1;border:0;border-radius:10px;padding:10px 4px;background:#2a3f33;color:#fff;font-weight:700;font-size:13px;white-space:nowrap}
#mhud .mbx button.hi{background:#16a34a}#mhud .mbx button.ok{background:#1f7a52}#mhud .mbx button.x{flex:0 0 42px;background:#ff5a4d}
#hWarn{margin-top:6px;font-size:12px;color:#ffd54f;min-height:0}#hWarn:empty{display:none}
#rpl{position:absolute;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));z-index:7;display:none;background:rgba(14,26,19,.95);color:#fff;border-radius:16px;padding:12px 14px;box-shadow:0 6px 18px #000a}
#rpl.on{display:block}#rpl .rh{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}#rpl .rh b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rpl .rh button{border:0;background:#ffffff22;color:#fff;width:32px;height:32px;border-radius:16px}
#rpl .rg{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;text-align:center}#rpl .rg b{display:block;font-size:18px}#rpl .rg small{font-size:10.5px;opacity:.7}
#rpBar{width:100%;margin:10px 0 8px;padding:0;accent-color:#4fc08a;background:transparent;border:0}
#rpl .rb{display:flex;gap:6px}#rpl .rb button{flex:1;border:0;border-radius:10px;padding:10px 4px;background:#ffffff1f;color:#fff;font-weight:700}#rpl .rb button.pri{background:#1f7a52}#rpl .rb button.on{background:#2f80ff}
@media(max-width:600px){#rpl .rg{grid-template-columns:repeat(3,1fr)}#rpl .rg b{font-size:16px}}
#ldov{position:fixed;inset:0;z-index:9998;background:rgba(10,20,14,.82);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center}#ldov b{display:block;font-size:18px;margin-bottom:6px}#ldov small{opacity:.75}
#blk{position:fixed;inset:0;z-index:10000;background:#000;color:#9be7b4;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;user-select:none;-webkit-user-select:none}
#blk.on{display:flex}#blk .bt{color:#ff6b5e;font-weight:700}#blk .bv{font-size:44px;font-weight:800}#blk .bs{opacity:.75}#blk .bh{position:absolute;bottom:40px;opacity:.45;font-size:13px}
`);

  /* =========================================================
     12. ÍCONES DAS ÁREAS, TAMANHO POR IMPORTÂNCIA
     ========================================================= */
  const areaOf = p => AREA[p.fn] || AREA[p.kind === 'e' ? 'estr' : 'outro'];
  const tileHtml = (p, sz) => { const a = areaOf(p); return '<span class="ico" style="width:' + (sz || 30) + 'px;height:' + (sz || 30) + 'px">' + glyphSvg(a[1], a[2], 'tile') + '</span>'; };
  // ícone da área no lugar do emoji; some quando o mapa está longe
  window.drawFnV14 = function (p, x, y) {
    if (V.z < 15.6) return;
    const a = areaOf(p), s = 26 * Math.max(.8, Math.min(1.1, IK)), im = svgImg('tile:' + a[1] + a[2], glyphSvg(a[1], a[2], 'tile'));
    if (im.ok) { ctx.save(); ctx.shadowBlur = 0; ctx.drawImage(im, x - s / 2, y - s * .85, s, s); ctx.restore(); }
  };
  // tamanho do marcador conforme o zoom e a importância: de longe vira bolinha ou some
  function ptVis(p) {
    const pri = MK_PRI[p.type] || 3, z = V.z, full = [0, 16, 17, 17.6][pri], dot = [0, 13.5, 15, 16][pri];
    if (z < dot) return null;
    if (z < full) return { dot: 1 };
    const f = z >= 18.5 ? 1.05 : z >= 18 ? 1 : z >= 17.5 ? .9 : .82, w = (p.type === 'aspersor' ? 22 : 32) * f;
    return { w, h: w * 1.3, label: p.type !== 'aspersor' && z >= (pri === 1 ? 16.6 : 17.4) };
  }
  window.drawPtsV14 = function (m) {
    ctx.save(); ctx.textAlign = 'center'; const labs = [];
    sortL(S.points).forEach(p => {
      if (p.hide || !lOn(p) || S.lay.m === false || S.fm[p.type] === false) return;
      const s = sp(p.lng, p.lat); if (s[0] < -80 || s[1] < -80 || s[0] > W + 80 || s[1] > H + 100) return;
      const q = mkOf(p.type), v = ptVis(p); if (!v) return;
      if (p.r && V.z >= 16) { ctx.beginPath(); ctx.arc(s[0], s[1], p.r / m, 0, 7); ctx.fillStyle = 'rgba(0,166,166,.15)'; ctx.fill(); ctx.strokeStyle = 'rgba(0,166,166,.6)'; ctx.lineWidth = 1; ctx.stroke(); }
      if (v.dot) { ctx.beginPath(); ctx.arc(s[0], s[1], p.type === 'aspersor' ? 3.5 : 5, 0, 7); ctx.fillStyle = q[0]; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff'; ctx.stroke(); return; }
      const im = svgImg('pin:' + p.type, glyphSvg(q[1], q[0], 'pin'));
      if (im.ok) ctx.drawImage(im, s[0] - v.w / 2, s[1] - v.h, v.w, v.h);
      if (v.label) labs.push({ p, s, pri: MK_PRI[p.type] || 3 });
    });
    // nomes: os mais importantes primeiro; se um nome encostaria em outro, ele não aparece
    ctx.font = '600 12px system-ui'; ctx.shadowColor = '#000'; ctx.fillStyle = '#fff'; const box = [];
    labs.sort((a, b) => a.pri - b.pri).forEach(L => {
      const w = ctx.measureText(L.p.name).width + 8, h = L.p.obs && L.p.sObs ? 34 : 18, bx = [L.s[0] - w / 2, L.s[1] + 2, L.s[0] + w / 2, L.s[1] + 2 + h];
      if (box.some(q => bx[0] < q[2] && bx[2] > q[0] && bx[1] < q[3] && bx[3] > q[1])) return; box.push(bx);
      ctx.shadowBlur = 4; ctx.fillText(L.p.name, L.s[0], L.s[1] + 14); if (L.p.obs && L.p.sObs) ctx.fillText(L.p.obs, L.s[0], L.s[1] + 29); ctx.shadowBlur = 0;
    });
    ctx.restore();
  };
  // novos usos de área entram nas listas antigas também
  Object.keys(AREA).forEach(k => { if (!FN[k]) FN[k] = [AREA[k][0], '▫️']; else FN[k][0] = AREA[k][0]; });
  FNK.p.splice(0, FNK.p.length, ...AREA_K.p); FNK.e.splice(0, FNK.e.length, ...AREA_K.e);
  lists = function () {
    const row = p => '<div class="li"><span class="lico">' + tileHtml(p) + '</span><div class="t"><b>' + esc(p.name) + '</b><small>' + esc(areaOf(p)[0]) + ' · ' + ha(pArea(p.c)) + (p.obs ? ' · ' + esc(p.obs) : '') + '</small>' + (hist(p) ? '<small>' + hist(p) + '</small>' : '') + '</div><div class="acts"><button class="btn s pri" data-info="p:' + p.id + '">Detalhes</button>' + (p.kind === 'e' ? '' : '<button class="btn s" data-sv="' + p.id + '">+ Serviço</button>') + '<button class="btn s" data-z="' + p.id + '">Ver</button><button class="btn s" data-xe="' + p.id + '">Editar</button><button class="btn s" data-e="' + p.id + '">Forma</button><button class="btn s" data-xh="' + p.id + '">' + (p.hide ? 'Mostrar' : 'Ocultar') + '</button><button class="btn s dn" data-dp="' + p.id + '">Excluir</button></div></div>';
    $('lP').innerHTML = S.paddocks.filter(p => p.kind !== 'e').map(row).join('') || '<div class="empty">Nenhum piquete. Use ＋ Criar › Piquete.</div>';
    $('lE').innerHTML = S.paddocks.filter(p => p.kind === 'e').map(row).join('') || '<div class="empty">Nenhuma estrutura. Use ＋ Criar › Estrutura.</div>';
    $('lLay').innerHTML = '';
  };
  // diálogo de piquete / estrutura com a grade de ícones
  metaDlg = async function (p, kind) {
    const v = p || {}; let sel = v.fn && AREA_K[kind].includes(v.fn) ? v.fn : null;
    const defCol = v.color || (kind === 'e' ? '#e0e0e0' : PAL[S.paddocks.length % PAL.length]);
    const grid = AREA_K[kind].map(k => '<button type="button" class="mkb' + (k === sel ? ' on' : '') + '" data-k="' + k + '">' + glyphSvg(AREA[k][1], AREA[k][2], 'tile') + '<span>' + esc(AREA[k][0]) + '</span></button>').join('');
    const ck = (k, l) => '<label class="ck"><input type="checkbox" name="' + k + '"' + (v[k] ? ' checked' : '') + '> ' + l + '</label>';
    return vdlg('<form><h2>' + (p ? 'Editar ' : 'Novo ') + (kind === 'e' ? 'estrutura' : 'piquete') + '</h2><label>' + (kind === 'e' ? 'Tipo de estrutura' : 'Uso do piquete') + '</label><div class="mkg">' + grid + '</div>' +
      '<label>Nome</label><input name="name" value="' + esc(v.name || '') + '" placeholder="' + (kind === 'e' ? 'Ex.: Curral de manejo' : 'Ex.: Piquete 3') + '">' +
      '<div class="row" style="margin-top:8px"><div><label>Cor do contorno</label><input type="color" name="color" value="' + esc(defCol) + '" style="height:42px;padding:2px"></div><div><label>Camada</label><select name="layer">' + S.layers.map(x => '<option value="' + x.id + '"' + ((v.layer || S.al || 'l0') === x.id ? ' selected' : '') + '>' + esc(x.name) + '</option>').join('') + '</select></div></div>' +
      '<label>Observações</label><textarea name="obs">' + esc(v.obs || '') + '</textarea>' +
      ck('hName', 'Ocultar o nome no mapa') + ck('hArea', 'Ocultar a área no mapa') + ck('sDim', 'Mostrar as medidas dos lados') + ck('sObs', 'Mostrar as observações no mapa') +
      '<div class="row" style="margin-top:12px"><button type="button" class="btn" data-x>Cancelar</button><button type="submit" class="btn pri">Salvar</button></div></form>', (d, done) => {
        d.querySelector('.mkg').onclick = e => { const b = e.target.closest('.mkb'); if (!b) return; sel = b.dataset.k; qa('.mkb', d).forEach(x => x.classList.toggle('on', x === b)); };
        d.querySelector('[data-x]').onclick = () => done(null);
        d.querySelector('form').onsubmit = e => {
          e.preventDefault(); const f = new FormData(e.target), fn = sel || (kind === 'e' ? 'estr' : 'outro');
          let name = (f.get('name') || '').trim();
          if (!name) { const n = S.paddocks.filter(x => x.fn === fn).length + (p ? 0 : 1); name = AREA[fn][0] + ' ' + n; }
          done({ name, fn, layer: f.get('layer'), color: f.get('color'), obs: f.get('obs') || '', hName: !!f.get('hName'), hArea: !!f.get('hArea'), sDim: !!f.get('sDim'), sObs: !!f.get('sObs') });
        };
      });
  };

  /* =========================================================
     13. TOCAR NO NOME: detalhes, opções e funções do item
     ========================================================= */
  document.body.insertAdjacentHTML('beforeend', '<dialog id="isheet" class="bsheet"></dialog>');
  const cen = c => c.reduce((s, q) => [s[0] + q[0] / c.length, s[1] + q[1] / c.length], [0, 0]);
  function hitAt(x, y) {
    let best = null, bd = 1e9; const t = (k, o, d) => { if (d < bd) { bd = d; best = { k, o }; } };
    if (S.lay.m !== false) S.points.forEach(p => {
      if (p.hide || !lOn(p) || S.fm[p.type] === false) return; const v = window.ptVis2 ? ptVis2(p) : ptVis(p); if (!v) return;
      const s = window.ptScr ? ptScr(p) : sp(p.lng, p.lat);
      if (v.dot) { const d = Math.hypot(s[0] - x, s[1] - y); if (d < 14) t('m', p, d); }
      else if (x > s[0] - v.w / 2 - 4 && x < s[0] + v.w / 2 + 4 && y > s[1] - v.h - 4 && y < s[1] + (v.label ? 20 : 4)) t('m', p, Math.hypot(s[0] - x, s[1] - v.h / 2 - y) * .5);
    });
    if (best) return best;
    S.paddocks.forEach(p => { if (!vis(p) || !lOn(p)) return; const s = sp(...cen(p.c)), hw = Math.max(40, (p.name || '').length * 4.2 * Math.max(.8, IK)); if (Math.abs(x - s[0]) < hw && y > s[1] - 30 * IK - 6 && y < s[1] + 40 * IK) t('p', p, Math.hypot(s[0] - x, s[1] - y)); });
    if (S.lay.l !== false) S.lines.forEach(l => { if (!lOn(l)) return; const s = sp(...l.c[Math.floor(l.c.length / 2)]); if (Math.abs(x - s[0]) < 60 && y > s[1] - 24 && y < s[1] + 8) t('l', l, Math.hypot(s[0] - x, s[1] - 8 - y)); });
    S.restr.forEach(r => { if (!rOn(r)) return; const s = sp(...(r.line ? r.c[Math.floor(r.c.length / 2)] : cen(r.c))); if (Math.abs(x - s[0]) < 60 && y > s[1] - 16 && y < s[1] + 22) t('r', r, Math.hypot(s[0] - x, s[1] - y)); });
    S.terras.forEach(r => { if (r.hide || !lOn(r)) return; const s = sp(...cen(r.c)); if (Math.abs(x - s[0]) < 70 && y > s[1] - 16 && y < s[1] + 22) t('t', r, Math.hypot(s[0] - x, s[1] - y)); });
    if (S.lay.me !== false) S.meas.forEach(r => { if (r.hide || r.p.length < 2) return; const s = sp(...midPt(r.p)); if (Math.abs(x - s[0]) < 70 && y > s[1] - 26 && y < s[1] + 4) t('me', r, Math.hypot(s[0] - x, s[1] - y)); });
    return best;
  }
  const navUrl = g => /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'https://maps.apple.com/?daddr=' + g[1] + ',' + g[0] : 'https://www.google.com/maps/dir/?api=1&destination=' + g[1] + ',' + g[0];
  const LSET = { p: 'paddocks', m: 'points', l: 'lines', r: 'restr', t: 'terras', me: 'meas' };
  function openInfo(k, o) {
    const r = [], A = [], row = (a, b) => r.push('<div class="ir"><span>' + a + '</span><b>' + b + '</b></div>'), act = (ic, l, attr, cls) => A.push('<button type="button" class="' + (cls || '') + '" ' + attr + '><span>' + ic + '</span>' + l + '</button>');
    const lay = S.layers.find(x => x.id === (o.layer || 'l0'));
    let icon = '', sub = '', extra = '', g = null;
    if (k === 'p') {
      const a = areaOf(o), Ar = pArea(o.c), per = o.c.reduce((s, q, i) => s + dist(q, o.c[(i + 1) % o.c.length]), 0); g = cen(o.c);
      icon = glyphSvg(a[1], a[2], 'tile'); sub = (o.kind === 'e' ? 'Estrutura' : 'Piquete') + ' · ' + a[0];
      row('Área', ha(Ar)); row('Perímetro', fmtD(per)); if (lay) row('Camada', esc(lay.name)); if (o.obs) row('Observações', esc(o.obs));
      if (o.kind !== 'e') {
        const cov = Object.keys(NOME).map(t => [t, Math.max(covP(o, t), ...S.ops.filter(x => x.manual && x.type === t && x.pid === o.id).map(x => (x.pct || 100) / 100))]).filter(x => x[1] > .005);
        if (cov.length) extra += '<h4>Cobertura dos serviços</h4>' + cov.map(([t, v]) => '<div class="cov"><div class="h"><span>' + NOME[t] + '</span><b>' + fmt(v * 100, 0) + '% · ' + fmt(v * Ar / 1e4) + ' ha</b></div><div class="bar"><i style="width:' + Math.min(100, v * 100) + '%;background:' + COR[t] + '"></i></div></div>').join('');
        const ops = S.ops.filter(x => (x.manual && x.pid === o.id) || (x.pq || []).some(q => q.id === o.id)).sort((a, b) => b.date - a.date).slice(0, 6);
        if (ops.length) extra += '<h4>Últimos serviços</h4>' + ops.map(x => { const q = (x.pq || []).find(q => q.id === o.id), a2 = q ? q.a : x.area; return '<div class="ir"><span>' + (NOME[x.type] || x.type) + ' · ' + new Date(x.date).toLocaleDateString('pt-BR') + '</span><b>' + ha(a2) + ' (' + fmt(Math.min(100, a2 / Ar * 100), 0) + '%)</b>' + (x.manual ? '' : '<button type="button" class="mini" data-oplay="' + x.id + '">▶</button>') + '</div>'; }).join('');
        const gs = S.gastos.filter(x => x.pid === o.id), tot = gs.reduce((s, x) => s + x.v, 0);
        if (gs.length) extra += '<h4>Gastos</h4><div class="ir"><span>' + gs.length + ' lançamento(s)</span><b>' + brl(tot) + ' · ' + brl(tot / (Ar / 1e4)) + '/ha</b></div>';
        const pl = S.plan.filter(x => x.pid === o.id && !x.done);
        if (pl.length) extra += '<h4>Programado</h4>' + pl.map(x => '<div class="ir"><span>' + (NOME[x.type] || x.type) + '</span><b>' + br(x.d) + '</b></div>').join('');
        act('＋', 'Serviço', 'data-sv="' + o.id + '"', 'pri'); act('R$', 'Gasto', 'data-ia="gasto"'); act('📅', 'Programar', 'data-ia="plan"');
      }
      act('✎', 'Editar dados', 'data-xe="' + o.id + '"'); act('▱', 'Editar forma', 'data-e="' + o.id + '"'); act('⤢', 'Ver no mapa', 'data-z="' + o.id + '"');
      act('📐', o.sDim ? 'Ocultar medidas' : 'Medidas dos lados', 'data-ia="dim"'); act(o.hide ? '👁' : '🙈', o.hide ? 'Mostrar' : 'Ocultar', 'data-xh="' + o.id + '"');
      act('🗑', 'Excluir', 'data-dp="' + o.id + '"', 'dn');
    } else if (k === 'm') {
      const q = mkOf(o.type); g = [o.lng, o.lat]; icon = glyphSvg(q[1], q[0], 'badge'); sub = 'Marcador · ' + q[2];
      row('Coordenada', fmtCoord(g)); if (me) row('Distância de você', fmtD(dist([me.lng, me.lat], g))); if (lay) row('Camada', esc(lay.name)); if (o.obs) row('Observações', esc(o.obs));
      act('✎', 'Editar', 'data-me="' + o.id + '"', 'pri'); act('✥', 'Mover', 'data-mm="' + o.id + '"'); act('📏', 'Medir até mim', 'data-ia="rule"');
      act(o.hide ? '👁' : '🙈', o.hide ? 'Mostrar' : 'Ocultar', 'data-mh="' + o.id + '"'); act('🗑', 'Excluir', 'data-dpt="' + o.id + '"', 'dn');
    } else if (k === 'l') {
      g = o.c[Math.floor(o.c.length / 2)]; icon = glyphSvg('bomba', o.kind === 'fio' ? '#d4a800' : '#1e88e5', 'badge').replace(GLYPH.bomba.replace(/#BG/g, o.kind === 'fio' ? '#d4a800' : '#1e88e5'), o.kind === 'fio' ? GLYPH.energia : '<path d="M2.5 15c3-6 5.5-6 8 0s5.5 6 11-3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>');
      sub = (o.kind === 'fio' ? 'Fiação' : 'Tubulação') + ' · ' + (o.sub ? 'subterrânea' : 'aérea / superficial');
      row('Comprimento', fmtD(pLen(o.c))); if (o.diam) row('Diâmetro / tensão', esc(o.diam)); if (o.prof) row('Profundidade', esc(o.prof) + ' cm'); if (lay) row('Camada', esc(lay.name)); if (o.obs) row('Observações', esc(o.obs));
      act('✎', 'Editar', 'data-le="' + o.id + '"', 'pri'); act('〰', 'Editar forma', 'data-sh="l:' + o.id + '"'); act('⤢', 'Ver no mapa', 'data-lz="' + o.id + '"'); act('🗑', 'Excluir', 'data-lk="' + o.id + '"', 'dn');
    } else if (k === 'r') {
      g = o.line ? o.c[Math.floor(o.c.length / 2)] : cen(o.c); icon = glyphSvg('atencao', '#d32f2f', 'badge'); sub = o.line ? 'Linha restrita' : 'Área restrita';
      row('Proibido', (o.serv || []).map(t => NOME[t]).join(', ')); row(o.line ? 'Comprimento' : 'Área', o.line ? fmtD(pLen(o.c)) + ' · faixa ' + fmt(o.larg || 3, 1) + ' m' : ha(pArea(o.c))); if (o.obs) row('Motivo', esc(o.obs));
      act('✎', 'Editar', 'data-re="' + o.id + '"', 'pri'); act('▱', 'Editar forma', 'data-sh="r:' + o.id + '"'); act('⤢', 'Ver no mapa', 'data-rz="' + o.id + '"'); act(o.hide ? '👁' : '🙈', o.hide ? 'Mostrar' : 'Ocultar', 'data-rh="' + o.id + '"'); act('🗑', 'Excluir', 'data-rd="' + o.id + '"', 'dn');
    } else if (k === 't') {
      g = cen(o.c); icon = glyphSvg('mata', terC[o.tipo] || '#90caf9', 'tile'); sub = 'Terra · ' + (terN[o.tipo] || '');
      row('Área', ha(pArea(o.c))); row('Perímetro', fmtD(o.c.reduce((s, q, i) => s + dist(q, o.c[(i + 1) % o.c.length]), 0))); if (o.obs) row('Observações', esc(o.obs));
      act('✎', 'Editar', 'data-te="' + o.id + '"', 'pri'); act('▱', 'Editar forma', 'data-sh="t:' + o.id + '"'); act('⤢', 'Ver no mapa', 'data-tz="' + o.id + '"'); act(o.hide ? '👁' : '🙈', o.hide ? 'Mostrar' : 'Ocultar', 'data-th="' + o.id + '"'); act('🗑', 'Excluir', 'data-td="' + o.id + '"', 'dn');
    } else if (k === 'me') {
      g = midPt(o.p); icon = '<svg viewBox="0 0 40 40" width="40" height="40"><circle cx="20" cy="20" r="18" fill="#00838f" stroke="#fff" stroke-width="3"/><g transform="translate(8 8)" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + UI.ruler + '</g></svg>'; sub = 'Medição salva';
      row(o.closed ? 'Perímetro' : 'Comprimento', fmtD(o.len)); if (o.area) row('Área', ha(o.area)); row('Data', new Date(o.date).toLocaleDateString('pt-BR')); if (o.obs) row('Observação', esc(o.obs));
      act('📏', 'Abrir na régua', 'data-mer="' + o.id + '"', 'pri'); act('✎', 'Renomear', 'data-men="' + o.id + '"'); act('⤢', 'Ver no mapa', 'data-mev="' + o.id + '"'); act(o.hide ? '👁' : '🙈', o.hide ? 'Mostrar' : 'Ocultar', 'data-meh="' + o.id + '"'); act('🗑', 'Excluir', 'data-mex="' + o.id + '"', 'dn');
    }
    if (window.G15info) G15info(k, o, row, act);
    act('⧉', 'Copiar coordenada', 'data-ia="copy"'); act('🧭', 'Como chegar', 'data-ia="nav"');
    const d = $('isheet');
    d.innerHTML = '<div class="ih"><span class="ico" style="width:44px;height:44px">' + icon + '</span><div><b>' + esc(o.name || '') + '</b><small>' + sub + '</small></div><button type="button" class="x" data-ia="x">✕</button></div><div class="irows">' + r.join('') + '</div>' + extra + '<div class="iacts">' + A.join('') + '</div>';
    d.onclick = e => {
      if (e.target === d) return d.close();
      const b = e.target.closest('button'); if (!b) return;
      const a = b.dataset.ia;
      d.close();
      if (a === 'gasto') gasto(o.id, null, 0);
      if (a === 'plan') planFor(o);
      if (a === 'dim') { o.sDim = !o.sDim; save(); render(); }
      if (a === 'copy') { LG = g; copyCoord(); }
      if (a === 'nav') window.open(navUrl(g), '_blank');
      if (a && window.G15act) G15act(a, k, o);
      if (a === 'rule') { measStart(); if (MS) { MS.m.push({ g: g.slice() }); getGps().then(q => { if (q && MS) { MS.m.push({ g: [q[0], q[1]] }); fitPts(MS.m.map(z => z.g)); hudUpd(1); draw(); } }); } }
    };
    d.showModal();
  }
  async function planFor(p) {
    const r = await ask('Programar atividade · ' + p.name, [{ k: 'type', l: 'Serviço', s: Object.keys(NOME).map(k => [k, NOME[k]]), v: $('opType').value }, { k: 'd', l: 'Data prevista', d: 1, v: ld() }, { k: 'note', l: 'Observação', v: '' }]);
    if (!r) return; S.plan.push({ id: uid(), pid: p.id, type: r.type, d: r.d || ld(), note: r.note.trim() }); save(); render(); toast('Atividade programada.');
  }
  document.body.addEventListener('click', e => { const b = e.target.closest('[data-info]'); if (!b) return; const [k, id] = b.dataset.info.split(':'), o = S[LSET[k]].find(x => x.id === id); if (o) openInfo(k, o); });

  /* ---------- tocar no mapa ---------- */
  const _tap15 = tap;
  tap = async function (x, y) {
    if (!mode && !T && !RP) { const h = hitAt(x, y); if (h) { $('tip').style.display = 'none'; return openInfo(h.k, h.o); } }
    return _tap15(x, y);
  };

  /* ---------- segurar o dedo (ou botão direito): menu do local ---------- */
  let LP = null;
  cv.addEventListener('pointerdown', e => {
    if (LP) clearTimeout(LP.t); LP = null;
    if (mode || T || P.size !== 1 || e.button > 0) return;
    const x0 = e.offsetX, y0 = e.offsetY;
    LP = { x: x0, y: y0, t: setTimeout(() => { if (!LP || !G || G.mv || P.size !== 1) return; G.mv = true; G.stop = 1; LP = null; try { navigator.vibrate && navigator.vibrate(25); } catch (er) { } ctxMenu(x0, y0); }, 550) };
  });
  cv.addEventListener('pointermove', e => { if (LP && Math.hypot(e.offsetX - LP.x, e.offsetY - LP.y) > 9) { clearTimeout(LP.t); LP = null; } });
  ['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, () => { if (LP) { clearTimeout(LP.t); LP = null; } }));
  cv.addEventListener('contextmenu', e => { if (!mode && !T) { e.preventDefault(); ctxMenu(e.offsetX, e.offsetY); } });
  function ctxMenu(x, y) {
    const g = ll(x, y), here = [];
    const h = hitAt(x, y); if (h) here.push(h);
    S.paddocks.filter(p => vis(p) && lOn(p) && inP(g, p.c)).sort((a, b) => pArea(a.c) - pArea(b.c)).forEach(p => { if (!here.some(q => q.o === p)) here.push({ k: 'p', o: p }); });
    S.restr.filter(r => rOn(r) && rHit(r, g)).forEach(r => { if (!here.some(q => q.o === r)) here.push({ k: 'r', o: r }); });
    S.terras.filter(t => !t.hide && lOn(t) && inP(g, t.c)).forEach(t => { if (!here.some(q => q.o === t)) here.push({ k: 't', o: t }); });
    const lab = q => { const n = { p: q.o.kind === 'e' ? 'Estrutura' : 'Piquete', m: 'Marcador', l: 'Linha', r: 'Restrição', t: 'Terra', me: 'Medição' }[q.k]; const ic = q.k === 'p' ? tileHtml(q.o, 28) : q.k === 'm' ? icoHtml(q.o.type, 28) : ''; return '<button type="button" class="il" data-cx="' + here.indexOf(q) + '">' + ic + '<span><b>' + esc(q.o.name || '') + '</b><small>' + n + '</small></span><i>›</i></button>'; };
    const acts = [['📍', 'Novo marcador aqui', 'mk'], ['★', 'Salvar coordenada', 'sv'], ['📏', 'Medir a partir daqui', 'me'], ['▱', 'Começar piquete aqui', 'pq'], ['🏠', 'Começar estrutura aqui', 'es'], ['⌖', 'Centralizar aqui', 'ce'], ['⧉', 'Copiar coordenada', 'cp'], ['🧭', 'Como chegar aqui', 'nv']];
    const d = $('isheet');
    d.innerHTML = '<div class="ih"><span class="ico" style="width:44px;height:44px">' + glyphSvg('outro', '#455a64', 'badge') + '</span><div><b>Este local</b><small class="mono">' + esc(fmtCoord(g)) + '</small></div><button type="button" class="x" data-ca="x">✕</button></div>' +
      (here.length ? '<h4>Neste local</h4>' + here.map(lab).join('') : '') + '<div class="iacts">' + acts.map(a => '<button type="button" data-ca="' + a[2] + '"><span>' + a[0] + '</span>' + a[1] + '</button>').join('') + '</div>';
    d.onclick = e => {
      if (e.target === d) return d.close();
      const b = e.target.closest('button'); if (!b) return; d.close();
      if (b.dataset.cx != null) { const q = here[+b.dataset.cx]; return setTimeout(() => openInfo(q.k, q.o), 50); }
      const a = b.dataset.ca;
      if (a === 'mk') newMarkerAt(g);
      if (a === 'sv') coAdd(g, 0, 'Ponto do mapa');
      if (a === 'me') { measStart(); if (MS) { MS.m.push({ g: g.slice() }); hudUpd(1); draw(); } }
      if (a === 'pq' || a === 'es') { cancelDraw(); $(a === 'pq' ? 'bPoly' : 'bStr').click(); if (mode === 'poly') { draft.push(g.slice()); drawBar(); toast('Primeiro canto marcado. Toque nos próximos.'); } }
      if (a === 'ce') { V.lng = g[0]; V.lat = g[1]; draw(); }
      if (a === 'cp') { LG = g; copyCoord(); }
      if (a === 'nv') window.open(navUrl(g), '_blank');
    };
    d.showModal();
  }

  /* =========================================================
     14. MENU: o painel lateral fica só com listas e configurações
     ========================================================= */
  {
    const sec = $('s-map'), grp = t => [...sec.querySelectorAll('details.grp')].find(d => d.querySelector('summary').textContent.includes(t));
    ['Criar', 'Medir, localizar'].forEach(t => { const d = grp(t); if (d) d.style.display = 'none'; });
    const it = grp('Itens do mapa'); if (it) { it.open = true; const first = sec.querySelector('details.grp'); if (first !== it) sec.insertBefore(it, first); }
    const co = grp('Coordenadas'); if (co) { const tg = co.querySelector('.tg'); if (tg) tg.style.display = 'none'; }
    const ca = grp('Camadas'); if (ca) { ca.querySelector('summary').textContent = '🗂 Camadas'; [...ca.querySelectorAll('h3')].filter(h => h.textContent === 'Filtros').forEach(h => h.style.display = 'none'); $('lLay').style.display = 'none'; }
    const tb = document.querySelector('.tabs button[data-t="map"]'); if (tb) tb.textContent = 'Itens';
    const q = $('q'); if (q) q.placeholder = '🔎 Pesquisar piquete, marcador, linha…';
  }
  // o botão Criar ganha o que estava só no menu antigo
  TILES[2][1].push(['coord', 'Digitar coordenada', () => $('bCoTxt').click()]);
  TILES[3][1].splice(4, 0, ['loc', 'Minha posição ao vivo', () => $('bGpsOn').click()], ['coord', 'Medir por coordenadas', () => $('bMedC').click()]);
  $('csheet').innerHTML = '<div class="ch"><b>Criar</b><button type="button" id="csX">✕</button></div>' + TILES.map((g, gi) => '<h4>' + g[0] + '</h4><div class="ctg">' + g[1].map((t, ti) => '<button type="button" data-ct="' + gi + ':' + ti + '">' + ui(t[0], 26) + '<span>' + t[1] + '</span></button>').join('') + '</div>').join('');
  $('csX').onclick = () => $('csheet').close();
  // filtros que estavam no painel vão para o painel de camadas
  const _lph = lpopHtml;
  lpopHtml = function () {
    return _lph() + '<div class="lh2">Tipos de marcador</div><div class="chips">' + Object.keys(MK).map(k => '<div class="chip ' + (S.fm[k] === false ? 'off' : '') + '" data-lp="fm:' + k + '">' + icoHtml(k, 18) + ' ' + esc(MK[k][2]) + '</div>').join('') + '</div>' +
      '<div class="lh2">Piquetes por tamanho (ha)</div><div class="row"><input id="fMin" type="number" min="0" step="0.1" placeholder="de" value="' + (S.minHa ?? '') + '"><input id="fMax" type="number" min="0" step="0.1" placeholder="até" value="' + (S.maxHa ?? '') + '"></div>';
  };
  $('lpop').addEventListener('click', e => { const b = e.target.closest('[data-lp^="fm:"]'); if (!b) return; e.stopPropagation(); const k = b.dataset.lp.slice(3); S.fm[k] = S.fm[k] === false; save(); render(); $('lpop').innerHTML = lpopHtml(); }, true);
  $('lpop').addEventListener('change', e => { if (e.target.id === 'fMin' || e.target.id === 'fMax') { S[e.target.id === 'fMin' ? 'minHa' : 'maxHa'] = e.target.value === '' ? null : parseFloat(e.target.value); save(); draw(); } });

  css(`
#map{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}
.bsheet{padding:14px 14px calc(14px + env(safe-area-inset-bottom,0px));width:min(560px,100vw);max-width:100vw;max-height:86vh;overflow:auto;margin:auto auto 0;border-radius:18px 18px 0 0}
.bsheet .ih{display:flex;align-items:center;gap:12px;margin-bottom:10px}.bsheet .ih>div{flex:1;min-width:0}.bsheet .ih b{display:block;font-size:18px}.bsheet .ih small{color:var(--mut)}.bsheet .mono{font-family:ui-monospace,Menlo,monospace}
.bsheet .x{border:0;background:var(--bg);width:36px;height:36px;border-radius:18px;font-size:16px;color:var(--ink);flex:none}
.bsheet h4{margin:14px 0 6px;font-size:12px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}
.irows{border:1px solid var(--ln);border-radius:12px;padding:2px 12px}.ir{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--ln)}.ir:last-child{border-bottom:0}.ir span{color:var(--mut)}.ir b{text-align:right}
.ir .mini{border:0;background:var(--ac2);color:var(--ac);border-radius:8px;padding:4px 9px;font-weight:700}
.iacts{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px}.iacts button{border:1px solid var(--ln);background:var(--pn);color:var(--ink);border-radius:12px;padding:10px 4px;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;font-weight:600;line-height:1.15}
.iacts button span{font-size:18px;line-height:1}.iacts button.pri{background:var(--ac);border-color:var(--ac);color:#fff}.iacts button.dn{color:var(--dn)}
@media(max-width:380px){.iacts{grid-template-columns:repeat(3,1fr)}}
.il{display:flex;align-items:center;gap:10px;width:100%;border:1px solid var(--ln);background:var(--pn);color:var(--ink);border-radius:12px;padding:8px 10px;margin-bottom:6px;text-align:left}.il span{flex:1}.il b{display:block}.il small{color:var(--mut)}.il i{font-style:normal;color:var(--mut);font-size:20px}
#rpl .rhb{display:flex;gap:6px;flex:none}#rpl .rhb button{border:0;background:#ffffff22;color:#fff;width:34px;height:34px;border-radius:17px;font-size:15px}#rpl .rhb button.off{opacity:.45}
#rpl .rb .spd{flex:1.4;display:flex;align-items:center;background:#ffffff1f;border-radius:10px}#rpl .rb .spd button{flex:none;width:38px;background:none;font-size:20px;padding:6px 0}#rpl .rb .spd button:disabled{opacity:.3}#rpl .rb .spd b{flex:1;text-align:center}
#rpl .rb #rpFol{flex:.6}
#vov{position:fixed;inset:0;z-index:10001;background:rgba(5,12,8,.85);color:#fff;display:flex;align-items:center;justify-content:center;text-align:center}#vov>div{width:min(320px,86vw)}#vov b{font-size:17px}
#vov .vbar{height:8px;background:#ffffff26;border-radius:4px;margin:14px 0;overflow:hidden}#vov .vbar i{display:block;height:100%;width:0;background:#4fc08a}#vov button{border:0;background:#ffffff26;color:#fff;border-radius:10px;padding:10px 18px;font-weight:700}
#lpop .row input{padding:8px}
`);

  /* ---------- para o módulo v15 ---------- */
  window.G14 = {
    ptVis, mkOf, svgImg, icoHtml, tileHtml, areaOf, openInfo, hitAt, vdlg, markerDlg, newMarkerAt, ui, UI, TILES,
    csBuild: () => { $('csheet').innerHTML = '<div class="ch"><b>Criar</b><button type="button" id="csX">✕</button></div>' + TILES.map((g, gi) => '<h4>' + g[0] + '</h4><div class="ctg">' + g[1].map((t, ti) => '<button type="button" data-ct="' + gi + ':' + ti + '">' + ui(t[0], 26) + '<span>' + t[1] + '</span></button>').join('') + '</div>').join(''); $('csX').onclick = () => $('csheet').close(); },
    lpop: { get: () => lpopHtml, set: f => { lpopHtml = f; } }, lpopToggle,
    // para o módulo v17 (edição de serviços)
    coverSeg, segRanges, opAreaT, fmtDur, hudSet, recSave, replayOpen,
    opRecalc: o => { const st = coverSeg(o.track, o.seg, o.width, 2500); o.area = st.areaU; o.areaT = st.areaT; o.dist = st.len; o.over = st.areaT > 0 ? Math.max(0, (1 - st.areaU / st.areaT) * 100) : 0; o.pq = paddocksOf(o); PASS.delete(o); JMP.delete(o); }
  };

  /* ---------- liga tudo ---------- */
  const _r14 = render;
  render = function () { _r14(); try { renderOps(); renderMeas(); implOpts(); } catch (e) { console.error(e); } };
  const _p14 = paint;
  paint = function () { _p14(); try { drawSavedMeas(); drawMe(); } catch (e) { console.error(e); } };
  $('trkAcc').value = String(S.trkAcc || 15);
  implOpts(); implApply();
  if (window.LOADED) onLoaded();
  else {
    window.addEventListener('gleba:loaded', () => { const o = $('ldov'); if (o) o.remove(); onLoaded(); }, { once: true });
    // enquanto o banco não responde, bloqueia a edição (nada que você fizer agora se perderia)
    setTimeout(() => { if (!window.LOADED && !$('ldov')) document.body.insertAdjacentHTML('beforeend', '<div id="ldov"><div><b>Carregando seus dados…</b><small>Aguarde. Nada é gravado até terminar.</small></div></div>'); }, 1200);
  }
  render(); draw();
})();
