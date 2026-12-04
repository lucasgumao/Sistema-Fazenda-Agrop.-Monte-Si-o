/* =====================================================================
   Gleba v19 · Relatório por piquete e safra
   Serviços (área e cobertura de cada piquete) e gastos (por piquete, ou
   rateados pela área do serviço) num período: safra, ano, 12 meses ou datas.
   Exporta CSV e imprime / salva PDF.
   ===================================================================== */
(function () {
  if (typeof S === 'undefined') return;
  const css = t => document.head.insertAdjacentHTML('beforeend', '<style>' + t + '</style>');
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const R$ = v => 'R$ ' + fmt(v, 2);
  const dd = t => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const dmy = t => new Date(t).toLocaleDateString('pt-BR');
  const isoD = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  css(`#rel{position:fixed;inset:0;z-index:60;background:var(--bg,#f6f7f5);color:var(--tx,#14201a);overflow:auto;display:none;-webkit-overflow-scrolling:touch}
#rel.on{display:block}
#rel .rh{position:sticky;top:0;z-index:2;background:var(--bg,#f6f7f5);padding:calc(10px + env(safe-area-inset-top,0px)) 14px 10px;border-bottom:1px solid var(--ln,#dde3dd)}
#rel .rt{display:flex;align-items:center;gap:10px}#rel .rt h2{flex:1;margin:0;font-size:19px}
#rel .rt button{border:0;background:#0000000f;border-radius:10px;width:40px;height:40px;font-size:18px}
#rel .rc{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px}
#rel .rc label{font-size:11px;font-weight:700;color:var(--mut,#667);display:block;margin-bottom:3px}
#rel .rc select,#rel .rc input{width:100%;font-size:16px;padding:8px;border-radius:10px;border:1px solid var(--ln,#ccd)}
#rel .rb{display:flex;gap:8px;margin-top:10px}#rel .rb .btn{flex:1}
#rel .rp{padding:14px 14px calc(30px + env(safe-area-inset-bottom,0px));max-width:900px;margin:0 auto}
#rel .kp{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-bottom:14px}
#rel .k{background:#fff;border:1px solid var(--ln,#dde3dd);border-radius:12px;padding:10px 12px}
#rel .k b{display:block;font-size:19px}#rel .k span{font-size:12px;color:var(--mut,#667)}
#rel .pq{background:#fff;border:1px solid var(--ln,#dde3dd);border-radius:14px;padding:12px;margin-bottom:12px;break-inside:avoid}
#rel .pq h3{margin:0;font-size:16px;display:flex;gap:8px;align-items:baseline}#rel .pq h3 small{font-weight:600;color:var(--mut,#667);font-size:12px}
#rel .pq h4{margin:12px 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--mut,#667)}
#rel table{width:100%;border-collapse:collapse;font-size:13px}
#rel td,#rel th{padding:5px 4px;border-bottom:1px solid #eef1ee;text-align:left;vertical-align:top}
#rel th{font-size:11px;color:var(--mut,#667);font-weight:700}#rel td.n,#rel th.n{text-align:right;white-space:nowrap}
#rel .dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px;vertical-align:1px}
#rel .tot{display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:8px;font-size:13px}#rel .tot b{font-weight:800}
#rel .mut{color:var(--mut,#667);font-size:12px}#rel .bar{height:6px;border-radius:3px;background:#e8ece8;overflow:hidden;margin-top:3px}#rel .bar i{display:block;height:100%;background:#1f7a4d}
#rel .emp{padding:30px 10px;text-align:center;color:var(--mut,#667)}
#rel .pt{display:none}
@media (min-width:700px){#rel .kp{grid-template-columns:repeat(4,1fr)}#rel .rc{grid-template-columns:repeat(4,1fr)}}
@media print{
 body.relp>*:not(#rel){display:none!important}
 html,body.relp{height:auto!important;overflow:visible!important;background:#fff!important}
 body.relp #rel{position:static;display:block;overflow:visible;background:#fff}
 body.relp #rel .rh{display:none}body.relp #rel .pt{display:block;margin:0 0 10px}
 body.relp #rel .rp{padding:0;max-width:none}body.relp #rel .k,body.relp #rel .pq{border-color:#bbb}
}`);
  document.body.insertAdjacentHTML('beforeend', '<div id="rel"><div class="rh"><div class="rt"><h2>Relatório por piquete</h2><button id="relX" title="Fechar">✕</button></div>' +
    '<div class="rc"><div><label>Período</label><select id="relPer"></select></div><div><label>Piquete</label><select id="relPq"></select></div>' +
    '<div id="relD1w"><label>De</label><input type="date" id="relD1"></div><div id="relD2w"><label>Até</label><input type="date" id="relD2"></div>' +
    '<div id="relSmw"><label>A safra começa em</label><select id="relSm"></select></div></div>' +
    '<div class="rb"><button class="btn" id="relCsv">Exportar CSV</button><button class="btn pri" id="relPrt">Imprimir / PDF</button></div></div>' +
    '<div class="rp" id="relB"></div></div>');
  $('relSm').innerHTML = MES.map((m, i) => '<option value="' + (i + 1) + '">' + m + '</option>').join('');

  const safM = () => S.safraM || 7;
  const safOf = t => { const d = new Date(t), y = d.getMonth() + 1 >= safM() ? d.getFullYear() : d.getFullYear() - 1; return y; };
  const safRange = y => [new Date(y, safM() - 1, 1).getTime(), new Date(y + 1, safM() - 1, 1).getTime()];
  const safLabel = y => safM() === 1 ? 'Ano ' + y : 'Safra ' + y + '/' + String(y + 1).slice(2) + ' (' + MES[safM() - 1] + '–' + MES[(safM() + 10) % 12] + ')';
  function periods() {
    const ts = S.ops.map(o => o.date).concat(S.gastos.map(g => g.d)).filter(Boolean), now = Date.now();
    const y0 = ts.length ? Math.min(safOf(Math.min(...ts)), safOf(now)) : safOf(now), y1 = safOf(now), out = [];
    for (let y = y1; y >= y0; y--) out.push(['s' + y, safLabel(y)]);
    if (safM() !== 1) { const a = new Date(now).getFullYear(); out.push(['y' + a, 'Ano ' + a], ['y' + (a - 1), 'Ano ' + (a - 1)]); }
    out.push(['12m', 'Últimos 12 meses'], ['all', 'Tudo'], ['cus', 'Escolher datas…']);
    return out;
  }
  function range() {
    const v = $('relPer').value, now = Date.now();
    if (v[0] === 's') return safRange(+v.slice(1));
    if (v[0] === 'y') { const y = +v.slice(1); return [new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()]; }
    if (v === '12m') return [now - 365 * 864e5, now + 864e5];
    if (v === 'cus') { const a = $('relD1').value, b = $('relD2').value; return [a ? new Date(a + 'T00:00:00').getTime() : 0, b ? new Date(b + 'T23:59:59').getTime() + 1 : now + 864e5]; }
    return [0, Infinity];
  }
  const pqs = () => S.paddocks.filter(p => p.kind !== 'e' && p.c && p.c.length > 2);

  // junta os dados do período
  function build() {
    const [t0, t1] = range(), sel = $('relPq').value, P = {};
    const slot = id => P[id] || (P[id] = { ops: [], gs: [] });
    S.ops.forEach(o => {
      if (!((o.fim || o.date) >= t0 && o.date < t1)) return;
      const pq = (o.pq || []).filter(x => S.paddocks.some(p => p.id === x.id));
      if (pq.length) pq.forEach(x => slot(x.id).ops.push({ o, a: x.a }));
      else slot('').ops.push({ o, a: o.area || 0 });
    });
    S.gastos.forEach(g => {
      if (!(g.d >= t0 && g.d < t1)) return;
      if (g.pid && S.paddocks.some(p => p.id === g.pid)) return slot(g.pid).gs.push({ g, f: 1 });
      const o = g.oid && S.ops.find(x => x.id === g.oid), pq = o && (o.pq || []).filter(x => S.paddocks.some(p => p.id === x.id));
      if (pq && pq.length) { const tot = pq.reduce((s, x) => s + x.a, 0) || 1; pq.forEach(x => slot(x.id).gs.push({ g, f: x.a / tot, rat: 1 })); }
      else slot('').gs.push({ g, f: 1 });
    });
    const list = pqs().filter(p => P[p.id] && (!sel || sel === p.id)).map(p => Object.assign({ p, area: pArea(p.c) }, P[p.id])).sort((a, b) => String(a.p.name).localeCompare(String(b.p.name), 'pt-BR', { numeric: true }));
    if (P[''] && !sel) list.push(Object.assign({ p: null, area: 0 }, P['']));
    const idle = sel ? [] : pqs().filter(p => !P[p.id]);
    return { t0, t1, list, idle };
  }
  const val = x => (x.g.v || 0) * x.f;
  function opWhen(o) {
    if (o.parts && o.parts.length > 1) return dd(o.parts[0].date) + '–' + dd(o.parts[o.parts.length - 1].date);
    return dd(o.date);
  }
  function render() {
    const R = build(), b = $('relB');
    const per = $('relPer').selectedOptions[0] ? $('relPer').selectedOptions[0].textContent : '';
    const pt = '<div class="pt"><h2 style="margin:0">Relatório por piquete · ' + esc(per) + '</h2><div class="mut">Fazenda Agropecuária Monte Sião · gerado em ' + dmy(Date.now()) + '</div></div>';
    if (!R.list.length) { b.innerHTML = pt + '<div class="emp">Nenhum serviço ou gasto neste período.</div>'; return; }
    const withP = R.list.filter(x => x.p), areaP = withP.reduce((s, x) => s + x.area, 0);
    const haW = R.list.reduce((s, x) => s + x.ops.reduce((a, y) => a + (y.a || 0), 0), 0);
    const gT = R.list.reduce((s, x) => s + x.gs.reduce((a, y) => a + val(y), 0), 0);
    const nOps = new Set([].concat(...R.list.map(x => x.ops.map(y => y.o.id)))).size;
    // resumo por tipo de serviço
    const byT = {}; R.list.forEach(x => x.ops.forEach(y => { const k = y.o.type; byT[k] = byT[k] || { a: 0, p: new Set() }; byT[k].a += y.a || 0; if (x.p) byT[k].p.add(x.p.id); }));
    let h = pt + '<div class="kp"><div class="k"><b>' + withP.length + '</b><span>piquetes com atividade · ' + ha(areaP) + '</span></div>' +
      '<div class="k"><b>' + ha(haW) + '</b><span>trabalhados em ' + nOps + ' serviço' + (nOps === 1 ? '' : 's') + '</span></div>' +
      '<div class="k"><b>' + R$(gT) + '</b><span>em gastos</span></div>' +
      '<div class="k"><b>' + (areaP > 0 ? R$(gT / (areaP / 1e4)) : '—') + '</b><span>por hectare (média)</span></div></div>';
    const ts = Object.keys(byT);
    if (ts.length) h += '<div class="pq"><h3>Serviços no período</h3><table><tr><th>Serviço</th><th class="n">Área</th><th class="n">Piquetes</th></tr>' +
      ts.sort((a, c) => byT[c].a - byT[a].a).map(k => '<tr><td><span class="dot" style="background:' + (COR[k] || '#888') + '"></span>' + esc(NOME[k] || k) + '</td><td class="n">' + ha(byT[k].a) + '</td><td class="n">' + byT[k].p.size + '</td></tr>').join('') + '</table></div>';
    R.list.forEach(x => {
      const gs = x.gs.reduce((a, y) => a + val(y), 0), byC = {};
      x.gs.forEach(y => { byC[y.g.cat] = (byC[y.g.cat] || 0) + val(y); });
      h += '<div class="pq"><h3>' + (x.p ? esc(x.p.name || 'Piquete') + ' <small>' + ha(x.area) + '</small>' : 'Fora dos piquetes') + '</h3>';
      if (x.ops.length) {
        h += '<h4>Serviços</h4><table><tr><th>Data</th><th>Serviço</th><th class="n">Área</th>' + (x.p ? '<th class="n">Cobertura</th>' : '') + '</tr>' +
          x.ops.sort((a, c) => a.o.date - c.o.date).map(y => {
            const cov = x.p && x.area > 0 ? Math.min(100, y.a / x.area * 100) : null;
            return '<tr><td>' + opWhen(y.o) + '</td><td><span class="dot" style="background:' + (y.o.color || COR[y.o.type] || '#888') + '"></span>' + esc(NOME[y.o.type] || y.o.type) + (y.o.impl ? '<div class="mut">' + esc(y.o.impl) + (y.o.oper ? ' · ' + esc(y.o.oper) : '') + '</div>' : '') + '</td><td class="n">' + ha(y.a || 0) + '</td>' +
              (cov != null ? '<td class="n">' + fmt(cov, 0) + '%<div class="bar"><i style="width:' + cov + '%"></i></div></td>' : '') + '</tr>';
          }).join('') + '</table>';
      }
      if (x.gs.length) {
        h += '<h4>Gastos</h4><table><tr><th>Data</th><th>Produto</th><th class="n">Qtd.</th><th class="n">Valor</th></tr>' +
          x.gs.sort((a, c) => a.g.d - c.g.d).map(y => {
            const q = nu(y.g.q * y.f, y.g.u);
            return '<tr><td>' + dd(y.g.d) + '</td><td>' + esc(y.g.item) + '<div class="mut">' + esc(CAT[y.g.cat] || y.g.cat) + (y.rat ? ' · rateado (' + fmt(y.f * 100, 0) + '%)' : '') + '</div></td><td class="n">' + (y.rat ? '≈ ' : '') + fmt(q[0], q[0] < 10 ? 2 : 0) + ' ' + q[1] + '</td><td class="n">' + (y.g.v ? (y.rat ? '≈ ' : '') + R$(val(y)) : '—') + '</td></tr>';
          }).join('') + '</table>';
      }
      h += '<div class="tot"><span>Gastos: <b>' + R$(gs) + '</b></span>' + (x.p && x.area > 0 && gs ? '<span><b>' + R$(gs / (x.area / 1e4)) + '</b>/ha</span>' : '') +
        Object.keys(byC).filter(k => byC[k] > 0).map(k => '<span>' + esc(CAT[k] || k) + ': ' + R$(byC[k]) + '</span>').join('') + '</div></div>';
    });
    if (R.idle.length) h += '<p class="mut">Sem atividade no período: ' + R.idle.map(p => esc(p.name || 'Piquete')).join(', ') + '.</p>';
    if (R.list.some(x => x.gs.some(y => y.rat))) h += '<p class="mut">Rateado: gasto lançado no serviço e sem piquete, dividido pela área que o serviço fez em cada piquete.</p>';
    b.innerHTML = h;
  }
  function csv() {
    const R = build(), n = v => String(+(+v || 0).toFixed(4)).replace('.', ','), rows = [['piquete', 'area_piquete_ha', 'registro', 'data', 'servico_ou_categoria', 'descricao', 'area_ha', 'cobertura_pct', 'quantidade', 'unidade', 'valor_rs', 'rateado']];
    R.list.forEach(x => {
      const nm = x.p ? x.p.name || 'Piquete' : 'Fora dos piquetes', ap = x.p ? n(x.area / 1e4) : '';
      x.ops.forEach(y => rows.push([nm, ap, 'servico', dmy(y.o.date), NOME[y.o.type] || y.o.type, [y.o.impl, y.o.oper].filter(Boolean).join(' / '), n((y.a || 0) / 1e4), x.p && x.area ? n(Math.min(100, y.a / x.area * 100)) : '', '', '', '', '']));
      x.gs.forEach(y => rows.push([nm, ap, 'gasto', dmy(y.g.d), CAT[y.g.cat] || y.g.cat, y.g.item, '', '', n(y.g.q * y.f), y.g.u, n(val(y)), y.rat ? 'sim' : 'nao']));
    });
    const q = v => { v = String(v == null ? '' : v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    dl('relatorio-piquetes-' + isoD(Date.now()) + '.csv', '﻿' + rows.map(r => r.map(q).join(';')).join('\n'));
  }
  function relOpen(pid) {
    const ps = periods(); $('relPer').innerHTML = ps.map(p => '<option value="' + p[0] + '">' + p[1] + '</option>').join('');
    if (S.relPer && ps.some(p => p[0] === S.relPer)) $('relPer').value = S.relPer;
    $('relPq').innerHTML = '<option value="">Todos</option>' + pqs().slice().sort((a, b) => String(a.name).localeCompare(String(b.name), 'pt-BR', { numeric: true })).map(p => '<option value="' + p.id + '">' + esc(p.name || 'Piquete') + '</option>').join('');
    $('relPq').value = pid || ''; $('relSm').value = safM();
    vis(); render(); $('rel').classList.add('on'); $('rel').scrollTop = 0;
  }
  function vis() { const c = $('relPer').value === 'cus'; $('relD1w').style.display = $('relD2w').style.display = c ? '' : 'none'; $('relSmw').style.display = c ? 'none' : ''; }
  $('relPer').onchange = () => { S.relPer = $('relPer').value; save(); vis(); render(); };
  $('relPq').onchange = render; $('relD1').onchange = render; $('relD2').onchange = render;
  $('relSm').onchange = () => { S.safraM = +$('relSm').value; save(); const keep = $('relPer').value[0] === 's' ? null : $('relPer').value; relOpen($('relPq').value); if (keep) { $('relPer').value = keep; vis(); render(); } };
  $('relX').onclick = () => $('rel').classList.remove('on');
  $('relCsv').onclick = csv;
  $('relPrt').onclick = () => {
    document.body.classList.add('relp');
    const off = () => { document.body.classList.remove('relp'); window.removeEventListener('afterprint', off); };
    window.addEventListener('afterprint', off); setTimeout(() => window.print(), 50); setTimeout(off, 60000);
  };
  // botão no Painel
  const dash = document.getElementById('s-dash');
  if (dash) dash.insertAdjacentHTML('afterbegin', '<button class="btn pri" id="bRel" type="button" style="width:100%;margin-bottom:12px">📊 Relatório por piquete e safra</button>');
  document.body.addEventListener('click', e => { if (e.target.closest('#bRel')) relOpen(); });
  // ação na ficha do piquete
  const _inf = window.G15info, _act = window.G15act;
  window.G15info = (k, o, row, act) => { if (_inf) _inf(k, o, row, act); if (k === 'p' && o.kind !== 'e') act('📊', 'Relatório', 'data-ia="rel"'); };
  window.G15act = (a, k, o) => { if (_act) _act(a, k, o); if (a === 'rel') { document.querySelectorAll('dialog[open]').forEach(d => d.close()); relOpen(o.id); } };
  window.GREL = { open: relOpen };
})();
