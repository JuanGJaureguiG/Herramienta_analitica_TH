/* Tablero Financiero · UNIMINUTO Sede Tolima-Huila
   Lee data.json (generado con build_data.py). Cifras en millones de pesos. */
(() => {
'use strict';

const C = {real:'#173a8e', ly:'#8db3ea', ppto:'#d9303e', ok:'#27a046', bad:'#e0344a',
           pri:'#2f7cf6', accent:'#E2962B', teal:'#2F7A6D', grid:'#e8edf5', txt:'#34425e'};
const ALL_CU = 'Todos', ALL_CAT = 'Todas';
const MES_CORTO = {Enero:'Ene',Febrero:'Feb',Marzo:'Mar',Abril:'Abr',Mayo:'May',Junio:'Jun',Julio:'Jul',
  Agosto:'Ago',Septiembre:'Sep',Octubre:'Oct',Noviembre:'Nov',Diciembre:'Dic'};
const TITULOS = {resumen:'Resumen general', ingresos:'Análisis de ingresos', costos:'Análisis de costos de personal',
  personal:'Personal por Centro Universitario', detalle:'Detalle de datos'};

let D, S, charts = [];
const $ = s => document.querySelector(s);

/* ---------------- Formato ---------------- */
const nf0 = new Intl.NumberFormat('es-CO',{maximumFractionDigits:0});
const nf1 = new Intl.NumberFormat('es-CO',{minimumFractionDigits:1,maximumFractionDigits:1});
const n0 = v => v == null || !isFinite(v) ? '—' : nf0.format(v);
const mon = v => v == null || !isFinite(v) ? '—' : '$' + nf0.format(v);
const pct = (v, sign) => v == null || !isFinite(v) ? '—' : (sign && v > 0 ? '+' : '') + nf1.format(v * 100) + '%';
const shortM = m => MES_CORTO[m] || m;
const compact = v => {           // etiquetas de gráficos: 20.410 → 20,4 mil
  if (v == null || !isFinite(v)) return '';
  const a = Math.abs(v);
  return a >= 1000 ? nf1.format(v / 1000) + ' mil' : nf0.format(v);
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------------- Datos ----------------
   IMPORTANTE: en la base, cada mes trae el valor ACUMULADO del año (enero → mes).
   · Modo "acum": se usa el valor del mes seleccionado tal cual.
   · Modo "mes": ejecución del mes = acumulado del mes − acumulado del mes anterior.
   · Personal (cantidad de personas) no es acumulado: se usa el valor del mes. */
const MNUM = {Enero:1,Febrero:2,Marzo:3,Abril:4,Mayo:5,Junio:6,Julio:7,Agosto:8,Septiembre:9,Octubre:10,Noviembre:11,Diciembre:12};
const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
const hasK = (rows, k) => rows.some(r => r[k] != null);
function agg(rows) { return {real: hasK(rows,'real') ? sum(rows,'real') : null, ppto: hasK(rows,'ppto') ? sum(rows,'ppto') : null}; }
const dif = (a, b) => a == null || b == null ? null : a - b;

function ingRows(anio, mes, cu = S.cu) {
  if (cu === 'Staff Rectoría') return [];
  const src = cu === ALL_CU ? D.ingresos_total : D.ingresos_cu.filter(r => r.cu === cu);
  return src.filter(r => r.anio === anio && r.mes === mes);
}
function cosRows(anio, mes, cu = S.cu, cat = S.cat) {
  return D.costos.filter(r => r.anio === anio && r.mes === mes && (cu === ALL_CU || r.cu === cu) && (cat === ALL_CAT || r.cat === cat));
}
function perRows(anio, mes, cu = S.cu) {
  return D.personal.filter(r => r.anio === anio && r.mes === mes && (cu === ALL_CU || r.cu === cu));
}
function raw(kind, anio, mes, cu = S.cu, cat = S.cat) {
  if (!mes) return {real: null, ppto: null};
  return agg(kind === 'ing' ? ingRows(anio, mes, cu) : kind === 'cos' ? cosRows(anio, mes, cu, cat) : perRows(anio, mes, cu));
}
const prevMes = mes => { const i = D.meta.meses.indexOf(mes), p = D.meta.meses[i - 1]; return p && MNUM[p] === MNUM[mes] - 1 ? p : null; };
/* valor según el modo de periodo */
function val(kind, anio, mes, cu = S.cu, cat = S.cat, mode = S.per) {
  const a = raw(kind, anio, mes, cu, cat);
  if (kind === 'per' || mode === 'acum') return a;
  const p = prevMes(mes);
  if (!p) return {real: null, ppto: null};
  const b = raw(kind, anio, p, cu, cat);
  return {real: dif(a.real, b.real), ppto: dif(a.ppto, b.ppto)};
}
/* costo mensual (para costo por persona): mes → ejecución del mes; acum → promedio mensual ene–mes */
function costoMensual(anio, mes, cu = S.cu) {
  if (S.per === 'mes') return val('cos', anio, mes, cu, ALL_CAT).real;
  const a = raw('cos', anio, mes, cu, ALL_CAT).real;
  return a == null ? null : a / MNUM[mes];
}
const hasLY = () => D.meta.anios.includes(S.anio - 1);
function periodLabel() {
  return S.per === 'acum' ? `acumulado ene–${shortM(S.mes).toLowerCase()} ${S.anio}` : `${S.mes} ${S.anio}`;
}
const PER_TXT = {acum: 'Acumulado a la fecha', mes: 'Ejecución del mes'};
/* ---------------- Plugin de etiquetas tipo "píldora" ---------------- */
const pillPlugin = {
  id: 'pills',
  afterDatasetsDraw(chart) {
    const {ctx, chartArea} = chart;
    chart.data.datasets.forEach((ds, di) => {
      const p = ds.pill; if (!p) return;
      const meta = chart.getDatasetMeta(di); if (meta.hidden) return;
      ctx.save();
      ctx.font = `600 ${p.size || 11}px 'IBM Plex Sans', sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      meta.data.forEach((el, i) => {
        const v = ds.data[i]; if (v == null || !isFinite(v)) return;
        const txt = (p.fmt || compact)(v);
        const w = ctx.measureText(txt).width + 10, h = 18;
        let x = el.x, y;
        const horiz = chart.options.indexAxis === 'y';
        if (horiz) {
          x = Math.min(el.x + w / 2 + 6, chartArea.right - w / 2); y = el.y;
        } else if (p.pos === 'point') {
          y = el.y + (p.dy || 0);
        } else if (p.pos === 'inside' && v >= 0 && Math.abs(el.base - el.y) > h + 8 && el.width >= w - 2) {
          y = el.y + h / 2 + 3;
        } else {
          y = v >= 0 ? el.y - h / 2 - 4 : el.y + h / 2 + 4;
        }
        y = Math.max(chartArea.top + h / 2, Math.min(chartArea.bottom - h / 2, y));
        const inside = !horiz && p.pos === 'inside' && v >= 0 && Math.abs(el.base - el.y) > h + 8 && el.width >= w - 2;
        const bg = typeof p.bg === 'function' ? p.bg(v, i) : p.bg;
        ctx.globalAlpha = ds._dimIdx && ds._dimIdx.includes(i) ? .6 : 1;
        if (!inside) { ctx.fillStyle = bg; roundRect(ctx, x - w / 2, y - h / 2, w, h, 4); ctx.fill(); }
        ctx.fillStyle = inside ? (p.fgIn || '#fff') : (p.fg || '#fff'); ctx.fillText(txt, x, y + .5);
      });
      ctx.restore();
    });
  }
};
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function mkChart(id, cfg) {
  const el = document.getElementById(id); if (!el) return;
  cfg.plugins = (cfg.plugins || []).concat(pillPlugin);
  const c = new Chart(el, cfg); charts.push(c); return c;
}
function baseOpts(extra = {}) {
  return Object.assign({
    responsive: true, maintainAspectRatio: false, animation: {duration: 350},
    layout: {padding: {top: 18, right: 8}},
    plugins: {legend: {display: false},
      tooltip: {backgroundColor: '#0c1631', padding: 10, titleFont: {weight: 600},
        callbacks: {label: c => ` ${c.dataset.label}: ${c.dataset.tipFmt ? c.dataset.tipFmt(c.raw) : mon(c.raw) + ' M'}`}}},
    scales: {
      x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}},
      y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => compact(v)}}
    }
  }, extra);
}
const alpha = (hex, a) => hex + Math.round(a * 255).toString(16).padStart(2, '0');

/* ---------------- Controles ---------------- */
function initControls() {
  const m = D.meta;
  $('#chipsMes').innerHTML = m.meses.map(x => `<button class="chip" data-mes="${x}">${shortM(x)} ${String(S.anio).slice(2)}</button>`).join('');
  $('#chipsAnio').innerHTML = m.anios.map(a => `<button class="chip" data-anio="${a}">${a}</button>`).join('');
  $('#fCu').innerHTML = [ALL_CU, ...m.cus].map(c => `<option>${c}</option>`).join('');
  $('#fCat').innerHTML = [ALL_CAT, ...m.categorias].map(c => `<option>${c}</option>`).join('');

  $('#chipsMes').onclick = e => { const b = e.target.closest('[data-mes]'); if (b) { S.mes = b.dataset.mes; render(); } };
  $('#chipsAnio').onclick = e => { const b = e.target.closest('[data-anio]'); if (b) { S.anio = +b.dataset.anio; render(); } };
  $('#segPer').onclick = e => { const b = e.target.closest('[data-per]'); if (b) { S.per = b.dataset.per; render(); } };
  $('#nav').onclick = e => { const b = e.target.closest('[data-page]'); if (b) { S.page = b.dataset.page; $('#sidebar').classList.remove('open'); render(); window.scrollTo(0,0); } };
  $('#fCu').onchange = e => { S.cu = e.target.value; render(); };
  $('#fCat').onchange = e => { S.cat = e.target.value; render(); };
  $('#fComp').onchange = e => { S.comp = e.target.value; render(); };
  let t; $('#fQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { S.q = e.target.value.trim(); if (S.q && S.page !== 'detalle') S.page = 'detalle'; render(); }, 220); };
  $('#btnReset').onclick = () => { S = defaults(); $('#fQ').value = ''; render(); };
  $('#burger').onclick = () => $('#sidebar').classList.toggle('open');

  $('#sbFoot').innerHTML = `Cifras en <b>${m.unidad.toLowerCase()}</b>, acumuladas del año (enero → mes) según la base.<br>Meses disponibles: ${m.meses.map(shortM).join(', ')}.<br>Fuente: ${esc(m.fuente)}.`;
  $('#foot').innerHTML = `UNIMINUTO · Sede Tolima-Huila · Dirección de Desarrollo Estratégico — datos agregados, actualizados el ${m.generado}.`;
}
function defaults() {
  const m = D.meta;
  return {page: 'resumen', mes: m.meses[m.meses.length - 1], anio: Math.max(...m.anios), per: 'acum',
          cu: ALL_CU, cat: ALL_CAT, comp: 'ppto', q: ''};
}
function syncControls() {
  const iSel = D.meta.meses.indexOf(S.mes);
  document.querySelectorAll('#chipsMes .chip').forEach((b, i) => {
    b.textContent = `${shortM(b.dataset.mes)} ${String(S.anio).slice(2)}`;
    b.classList.toggle('on', b.dataset.mes === S.mes);
    b.classList.toggle('in', S.per === 'acum' && i < iSel);
  });
  document.querySelectorAll('#chipsAnio .chip').forEach(b => b.classList.toggle('on', +b.dataset.anio === S.anio));
  document.querySelectorAll('#segPer button').forEach(b => b.classList.toggle('on', b.dataset.per === S.per));
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.page === S.page));
  $('#fCu').value = S.cu; $('#fCat').value = S.cat; $('#fComp').value = S.comp;
  $('#pageTitle').textContent = TITULOS[S.page];
  const compTxt = S.comp === 'ly' ? 'Año anterior' : 'Presupuesto';
  $('#crumbs').innerHTML = [
    `Centro Universitario: <b>${esc(S.cu)}</b>`, `Categoría: <b>${esc(S.cat)}</b>`,
    `Periodo: <b>${PER_TXT[S.per]} · ${S.mes} ${S.anio}</b>`, `Comparación: <b>${compTxt}</b>`, `Unidad: <b>millones de pesos</b>`
  ].join(' &nbsp;·&nbsp; ');
}

/* ---------------- Render principal ---------------- */
function render() {
  charts.forEach(c => c.destroy()); charts = [];
  syncControls();
  ({resumen: pResumen, ingresos: () => pAnalisis('ing'), costos: () => pAnalisis('cos'),
    personal: pPersonal, detalle: pDetalle})[S.page]();
}

/* ===== Comparador según "Comparar contra" ===== */
function baseOf(kind, anio, mes, cu = S.cu, cat = S.cat) {
  if (S.comp === 'ly') return D.meta.anios.includes(anio - 1) ? val(kind, anio - 1, mes, cu, cat).real : null;
  return val(kind, anio, mes, cu, cat).ppto;
}
const lab = m => `${shortM(m)} ${String(S.anio).slice(2)}`;
const dimOf = () => D.meta.meses.map((m, i) => m === S.mes ? -1 : i).filter(i => i >= 0);
const parenN = v => v == null ? '—' : v < 0 ? `(${n0(-v)})` : n0(v);
const parenP = v => v == null || !isFinite(v) ? '—' : v < 0 ? `(${nf1.format(-v * 100)}%)` : nf1.format(v * 100) + '%';
const modeNote = () => S.per === 'mes' && !prevMes(S.mes)
  ? `<div class="note">La ejecución del mes se calcula como acumulado del mes − acumulado del mes anterior. <b>${S.mes}</b> es el primer mes de la base, por eso no tiene valor mensual: elija otro mes o “Acumulado a la fecha”.</div>` : '';

/* ================= PÁGINA: ANÁLISIS (ingresos / costos) ================= */
function pAnalisis(kind) {
  const isIng = kind === 'ing';
  const good = d => isIng ? d >= 0 : d <= 0;          // ingresos: por encima es bueno; costos: por debajo es bueno
  const name = isIng ? 'Ingresos' : 'Costos de personal';
  const ms = D.meta.meses, acum = S.per === 'acum';
  const compTxt = S.comp === 'ly' ? 'año anterior' : 'presupuesto';

  if (isIng && S.cu === 'Staff Rectoría') {
    $('#view').innerHTML = `<div class="note">“Staff Rectoría” no registra ingresos propios: en la base, esa fila corresponde al consolidado de la sede. Seleccione otro Centro Universitario o “Todos”.</div>`;
    return;
  }
  const cur = val(kind, S.anio, S.mes);
  const ly = hasLY() ? val(kind, S.anio - 1, S.mes) : null;
  const base = baseOf(kind, S.anio, S.mes);
  const d = dif(cur.real, base), dp = d != null && base ? d / base : null;
  const ejec = cur.ppto ? cur.real / cur.ppto : null;
  const gap = dif(cur.ppto, cur.real);
  const gLY = ly && ly.real && cur.real != null ? cur.real / ly.real - 1 : null;
  const ytd = raw(kind, S.anio, S.mes);
  const runRate = ytd.real != null ? ytd.real / MNUM[S.mes] : null;
  const proy = runRate != null ? runRate * 12 : null;
  const cls = v => v == null ? 'neu' : good(v) ? 'up' : 'down';
  const arrow = v => v == null ? '' : v >= 0 ? '▲' : '▼';

  const monthly = ms.map(m => {
    const a = val(kind, S.anio, m), l = hasLY() ? val(kind, S.anio - 1, m).real : null, b = baseOf(kind, S.anio, m);
    return {mes: m, real: a.real, ppto: a.ppto, ly: l, base: b, dv: dif(a.real, b)};
  });
  // Total de la tabla: en acumulado = último mes (no se suman acumulados); en mensual = suma de meses
  const last = [...monthly].reverse().find(r => r.real != null) || {};
  const tot = acum ? {real: last.real, base: last.base}
                   : {real: monthly.some(r => r.real != null) ? sum(monthly, 'real') : null, base: monthly.some(r => r.base != null) ? sum(monthly.filter(r => r.real != null), 'base') : null};
  const dimIdx = dimOf();
  const catNote = isIng && S.cat !== ALL_CAT ? `<div class="note">El filtro de categoría aplica solo a costos de personal; los ingresos se muestran sin ese filtro.</div>` : '';

  $('#view').innerHTML = `${catNote}${modeNote()}
  <div class="grid g-an">
    <div class="card a-sum">
      <h2>Resumen financiero · ${name}</h2>
      <div class="kpis">
        <div class="kpi"><div class="t">${acum ? 'Real acumulado' : 'Real del mes'}</div>
          <div class="v">${mon(cur.real)}<small>M</small></div>
          <div class="d"><span class="${cls(d)}">${arrow(d)} ${pct(dp, true)}</span> vs ${compTxt}<br>de <b>${mon(base)} M</b></div></div>
        <div class="kpi"><div class="t">Ejecución presupuestal</div>
          <div class="v">${pct(ejec)}</div>
          <div class="d">${gap == null ? 'Sin presupuesto' : gap >= 0 ? `<b>${mon(gap)} M</b> por debajo del presupuesto` : `<b>${mon(-gap)} M</b> por encima del presupuesto`}</div>
          <div class="bar"><i style="width:${Math.min(100, (ejec || 0) * 100)}%;background:${ejec == null ? '#ccc' : good(cur.real - cur.ppto) ? C.ok : C.bad}"></i></div></div>
        <div class="kpi"><div class="t">Variación vs ${hasLY() ? S.anio - 1 : 'año anterior'}</div>
          <div class="v ${gLY == null ? 'neu' : cls(gLY)}">${gLY == null ? 'n/d' : pct(gLY, true)}</div>
          <div class="d">${ly && ly.real != null ? `Real ${S.anio - 1}: <b>${mon(ly.real)} M</b>` : 'Sin datos del año anterior en la base'}</div></div>
        <div class="kpi"><div class="t">Proyección a diciembre</div>
          <div class="v">${mon(proy)}<small>M</small></div>
          <div class="d">Ritmo de <b>${mon(runRate)} M</b> por mes<br>(promedio ene–${shortM(S.mes).toLowerCase()})</div></div>
      </div>
    </div>
    <div class="card a-var">
      <h2 class="c">Variación vs ${compTxt} por mes · ${acum ? 'acumulado' : 'mensual'}</h2>
      <div class="chart">${monthly.some(r => r.dv != null) ? '<canvas id="cVar"></canvas>' : '<div class="empty">Sin datos para comparar.</div>'}</div>
    </div>
    <div class="card a-tab">
      <h2 class="c">${name} por mes · ${S.anio} (${acum ? 'acumulado' : 'mensual'})</h2>
      <div class="tbl-wrap"><table class="t">
        <thead><tr><th>Mes</th><th>Real</th><th>${S.comp === 'ly' ? `Real ${S.anio - 1}` : 'Presupuesto'}</th><th>$ Var</th><th>% Var</th></tr></thead>
        <tbody>${monthly.map(r => {
          const mark = r.dv == null ? '' : good(r.dv) ? '<span class="ok">✓</span>' : '<span class="ko">✗</span>';
          return `<tr class="${r.mes === S.mes ? 'sel' : ''}"><td>${r.mes} ${S.anio}</td><td>${n0(r.real)}</td><td>${n0(r.base)}</td>
            <td>${parenN(r.dv)}${mark}</td><td>${parenP(r.base ? r.dv / r.base : null)}</td></tr>`;
        }).join('')}
        <tr class="tot"><td>${acum ? `Acumulado a ${shortM(last.mes || S.mes).toLowerCase()}` : 'Total meses'}</td><td>${n0(tot.real)}</td><td>${n0(tot.base)}</td>
          <td>${parenN(dif(tot.real, tot.base))}</td><td>${parenP(tot.base ? (tot.real - tot.base) / tot.base : null)}</td></tr></tbody>
      </table></div>
      <p class="sub" style="margin:10px 0 0">✓ = favorable (${isIng ? 'ingreso igual o superior' : 'costo igual o inferior'} a la comparación). Cifras en millones de pesos.
        ${acum ? 'Cada fila es el acumulado del año hasta ese mes.' : 'Cada fila es la ejecución del mes (acumulado del mes − acumulado del mes anterior).'}</p>
    </div>
  </div>

  <div class="card" style="margin-bottom:14px">
    <h2 class="c">Tendencia de ${name.toLowerCase()} por mes · ${acum ? 'acumulado del año' : 'ejecución mensual'}</h2>
    <div class="legend"><span><i style="background:${C.real}"></i>Real ${S.anio}</span>${hasLY() ? `<span><i style="background:${C.ly}"></i>Año anterior (${S.anio - 1})</span>` : ''}<span><i style="background:${C.ppto}"></i>Presupuesto</span></div>
    <div class="chart xl"><canvas id="cTrend"></canvas></div>
  </div>

  <div class="grid g2">
    <div class="card"><h2 class="c">${name} por Centro Universitario · ${periodLabel()}</h2>
      <div class="legend"><span><i style="background:${C.real}"></i>Real</span><span><i style="background:${C.ppto}"></i>Presupuesto</span></div>
      <div class="chart tall"><canvas id="cCu"></canvas></div>
      <p class="sub" style="margin:6px 0 0">Haga clic en una barra para filtrar por ese Centro Universitario.</p></div>
    ${isIng ? `<div class="card"><h2 class="c">Ejecución presupuestal de ingresos por CU · ${periodLabel()}</h2><div class="tbl-wrap">${cuExecTable('ing')}</div></div>`
            : `<div class="card"><h2 class="c">Costos por categoría · ${periodLabel()}</h2>
               <div class="legend"><span><i style="background:${C.real}"></i>Real</span><span><i style="background:${C.ppto}"></i>Presupuesto</span></div>
               <div class="chart tall"><canvas id="cCat"></canvas></div>
               <p class="sub" style="margin:6px 0 0">Haga clic en una barra para filtrar por esa categoría.</p></div>`}
  </div>
  ${!isIng ? `<div class="card"><h2 class="c">Ejecución presupuestal de costos por CU · ${periodLabel()}</h2><div class="tbl-wrap">${cuExecTable('cos')}</div></div>` : ''}`;

  if (document.getElementById('cVar')) mkChart('cVar', {type: 'bar',
    data: {labels: ms.map(lab), datasets: [{label: `$ Var vs ${compTxt}`, data: monthly.map(r => r.dv),
      backgroundColor: monthly.map((r, i) => alpha(r.dv == null ? '#999999' : good(r.dv) ? C.ok : C.bad, dimIdx.includes(i) ? .55 : 1)),
      borderRadius: 3, maxBarThickness: 46, _dimIdx: dimIdx,
      pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: v => v < 0 ? `(${compact(-v)})` : compact(v)}}]},
    options: baseOpts({scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}},
      y: {grid: {color: C.grid}, border: {display: false}, title: {display: true, text: `$ Var vs ${compTxt}`, font: {weight: 700}},
          ticks: {color: C.txt, callback: v => v < 0 ? `(${compact(-v)})` : compact(v)}}}})});

  const ds = [{type: 'line', label: 'Presupuesto', data: monthly.map(r => r.ppto), borderColor: C.ppto, backgroundColor: C.ppto,
      borderWidth: 2.5, pointRadius: 3, tension: .25, order: 0, spanGaps: true, pill: {bg: C.ppto, pos: 'point', dy: -15}},
    {label: `Real ${S.anio}`, data: monthly.map(r => r.real), backgroundColor: ms.map((m, i) => alpha(C.real, dimIdx.includes(i) ? .55 : 1)),
      borderRadius: 3, order: 1, _dimIdx: dimIdx, pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside'}}];
  if (hasLY()) ds.push({label: `Real ${S.anio - 1}`, data: monthly.map(r => r.ly), backgroundColor: ms.map((m, i) => alpha(C.ly, dimIdx.includes(i) ? .55 : 1)),
      borderRadius: 3, order: 2, _dimIdx: dimIdx, pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside', fgIn: '#10275e'}});
  mkChart('cTrend', {type: 'bar', data: {labels: ms.map(lab), datasets: ds},
    options: baseOpts({datasets: {bar: {categoryPercentage: .72, barPercentage: .92}}})});

  const cus = D.meta.cus.filter(c => !(isIng && c === 'Staff Rectoría'));
  const byCu = cus.map(c => ({cu: c, ...val(kind, S.anio, S.mes, c, S.cat)})).sort((a, b) => (b.real || 0) - (a.real || 0));
  horizBar('cCu', byCu.map(r => r.cu), byCu.map(r => r.real), byCu.map(r => r.ppto), S.cu, l => { S.cu = S.cu === l ? ALL_CU : l; render(); });
  if (!isIng) {
    const byCat = D.meta.categorias.map(c => ({cat: c, ...val('cos', S.anio, S.mes, S.cu, c)})).sort((a, b) => (b.real || 0) - (a.real || 0));
    horizBar('cCat', byCat.map(r => r.cat), byCat.map(r => r.real), byCat.map(r => r.ppto), S.cat, l => { S.cat = S.cat === l ? ALL_CAT : l; render(); });
  }
}

function horizBar(id, labels, real, ppto, selected, onPick) {
  const allSel = selected === ALL_CU || selected === ALL_CAT;
  const hi = labels.map(l => allSel || l === selected ? 1 : .35);
  mkChart(id, {type: 'bar', data: {labels, datasets: [
      {label: 'Real', data: real, backgroundColor: hi.map(a => alpha(C.real, a)), borderRadius: 3, pill: {bg: '#dbe8fb', fg: '#1c2b4d'}},
      {label: 'Presupuesto', data: ppto, backgroundColor: hi.map(a => alpha(C.ppto, a * .85)), borderRadius: 3}]},
    options: baseOpts({indexAxis: 'y', layout: {padding: {right: 54}},
      datasets: {bar: {categoryPercentage: .74, barPercentage: .9}},
      onClick: (e, els) => { if (els.length) onPick(labels[els[0].index]); },
      onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; },
      scales: {x: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => compact(v)}},
               y: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}}}})});
}

function cuExecTable(kind) {
  const isIng = kind === 'ing';
  const okE = e => isIng ? e >= 1 : e <= 1, okG = g => isIng ? g >= 0 : g <= 0;
  const cus = D.meta.cus.filter(c => !(isIng && c === 'Staff Rectoría'));
  const rows = cus.map(c => ({cu: c, ...val(kind, S.anio, S.mes, c, S.cat), ly: hasLY() ? val(kind, S.anio - 1, S.mes, c, S.cat).real : null}))
    .sort((a, b) => (b.real || 0) - (a.real || 0));
  const T = val(kind, S.anio, S.mes, ALL_CU, S.cat), TL = hasLY() ? val(kind, S.anio - 1, S.mes, ALL_CU, S.cat).real : null;
  const totCu = sum(rows, 'real');
  return `<table class="t"><thead><tr><th>Centro Universitario</th><th>Real</th><th>Presupuesto</th><th>% Ejec.</th><th>Part. %</th>${hasLY() ? `<th>Var vs ${S.anio - 1}</th>` : ''}</tr></thead><tbody>
  ${rows.map(r => {
    const e = r.ppto && r.real != null ? r.real / r.ppto : null, g = r.ly && r.real != null ? r.real / r.ly - 1 : null;
    return `<tr class="${r.cu === S.cu ? 'sel' : ''}"><td>${r.cu}</td><td>${n0(r.real)}</td><td>${n0(r.ppto)}</td>
      <td class="${e == null ? '' : okE(e) ? 'up' : 'down'}">${pct(e)}</td><td>${pct(totCu && r.real != null ? r.real / totCu : null)}</td>
      ${hasLY() ? `<td class="${g == null ? '' : okG(g) ? 'up' : 'down'}">${pct(g, true)}</td>` : ''}</tr>`;
  }).join('')}
  <tr class="tot"><td>Total sede</td><td>${n0(T.real)}</td><td>${n0(T.ppto)}</td><td>${pct(T.ppto && T.real != null ? T.real / T.ppto : null)}</td><td>${T.real != null ? '100%' : '—'}</td>
    ${hasLY() ? `<td>${pct(TL && T.real != null ? T.real / TL - 1 : null, true)}</td>` : ''}</tr>
  </tbody></table>`;
}

/* ================= PÁGINA: RESUMEN GENERAL ================= */
function pResumen() {
  const ms = D.meta.meses;
  const ing = val('ing', S.anio, S.mes), cos = val('cos', S.anio, S.mes), per = raw('per', S.anio, S.mes);
  const ingLY = hasLY() ? val('ing', S.anio - 1, S.mes) : null, cosLY = hasLY() ? val('cos', S.anio - 1, S.mes) : null;
  const part = ing.real ? cos.real / ing.real : null, partP = ing.ppto ? cos.ppto / ing.ppto : null;
  const margen = dif(ing.real, cos.real);
  const cm = costoMensual(S.anio, S.mes), cpp = per.real && cm != null ? cm / per.real : null;
  const noIng = S.cu === 'Staff Rectoría';
  const vs = (a, b, inv) => {
    if (a == null || !b) return '<span class="neu">sin comparación</span>';
    const v = a / b - 1, ok = inv ? v <= 0 : v >= 0;
    return `<span class="${ok ? 'up' : 'down'}">${v >= 0 ? '▲' : '▼'} ${pct(v, true)}</span>`;
  };
  const sfx = S.per === 'acum' ? ' (acumulado)' : ' (mes)';

  $('#view').innerHTML = `${modeNote()}
  ${noIng ? '<div class="note">“Staff Rectoría” no registra ingresos propios (en la base, esa fila es el consolidado de la sede). Se muestran solo costos y personal.</div>' : ''}
  ${S.cat !== ALL_CAT ? `<div class="note">Costos filtrados por la categoría <b>${esc(S.cat)}</b>; la participación sobre ingresos se calcula solo con esa categoría.</div>` : ''}
  <div class="grid g5">
    <div class="kpi big"><div class="t">Ingresos reales${sfx}</div><div class="v">${noIng ? '—' : mon(ing.real)}<small>${noIng ? '' : 'M'}</small></div>
      <div class="d">${noIng ? 'No aplica' : `${vs(ing.real, ing.ppto)} vs presupuesto<br>${hasLY() ? `${vs(ing.real, ingLY.real)} vs ${S.anio - 1}` : ''}`}</div></div>
    <div class="kpi big"><div class="t">Costos de personal${sfx}</div><div class="v">${mon(cos.real)}<small>M</small></div>
      <div class="d">${vs(cos.real, cos.ppto, true)} vs presupuesto<br>${hasLY() ? `${vs(cos.real, cosLY.real, true)} vs ${S.anio - 1}` : ''}</div></div>
    <div class="kpi big"><div class="t">Participación costos / ingresos</div><div class="v">${noIng ? '—' : pct(part)}</div>
      <div class="d">${noIng ? 'No aplica' : `Presupuestada: <b>${pct(partP)}</b><br>${part != null && partP != null ? (part <= partP ? '<span class="up">Dentro de lo previsto</span>' : '<span class="down">Por encima de lo previsto</span>') : ''}`}</div></div>
    <div class="kpi big"><div class="t">Ingresos − costos de personal</div><div class="v">${noIng ? '—' : mon(margen)}<small>${noIng ? '' : 'M'}</small></div>
      <div class="d">${noIng ? 'No aplica' : `Presupuestado: <b>${mon(dif(ing.ppto, cos.ppto))} M</b>`}</div></div>
    <div class="kpi big"><div class="t">Personal · ${S.mes}</div><div class="v">${n0(per.real)}</div>
      <div class="d">Presupuesto planta: <b>${n0(per.ppto)}</b><br>Costo mensual por persona: <b>${cpp == null ? '—' : nf1.format(cpp)} M</b></div></div>
  </div>

  <div class="grid g2" style="grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)">
    <div class="card"><h2 class="c">Ingresos vs costos de personal · ${S.anio} (${S.per === 'acum' ? 'acumulado' : 'mensual'})</h2>
      <div class="legend"><span><i style="background:${C.real}"></i>Ingresos reales</span><span><i style="background:${C.accent}"></i>Costos de personal</span><span><i style="background:${C.ppto}"></i>% Participación</span></div>
      <div class="chart xl"><canvas id="cMix"></canvas></div></div>
    <div class="card"><h2 class="c">Margen después de personal · ${S.anio} (${S.per === 'acum' ? 'acumulado' : 'mensual'})</h2>
      <div class="legend"><span><i style="background:${C.teal}"></i>Real</span><span><i style="background:${C.ly}"></i>Presupuestado</span></div>
      <div class="chart xl"><canvas id="cMar"></canvas></div></div>
  </div>

  <div class="card"><h2 class="c">Indicadores por Centro Universitario · ${periodLabel()}</h2>
    <div class="tbl-wrap">${resumenCuTable()}</div>
    <p class="sub" style="margin:8px 0 0">Ingresos y costos en millones de pesos. Personal: cantidad de personas reportada en ${S.mes}. Costo por persona: costo mensual ${S.per === 'acum' ? '(promedio ene–' + shortM(S.mes).toLowerCase() + ')' : 'del mes'} ÷ personal.</p></div>`;

  const dim = dimOf();
  const iM = ms.map(m => val('ing', S.anio, m)), cM = ms.map(m => val('cos', S.anio, m));
  const pr = ms.map((m, i) => iM[i].real && cM[i].real != null ? cM[i].real / iM[i].real : null);
  mkChart('cMix', {type: 'bar', data: {labels: ms.map(lab), datasets: [
      {type: 'line', label: '% Participación', data: pr, yAxisID: 'y1', borderColor: C.ppto, backgroundColor: C.ppto, borderWidth: 2.5,
       pointRadius: 3, tension: .25, order: 0, spanGaps: true, tipFmt: v => pct(v), pill: {bg: C.ppto, pos: 'point', dy: -14, fmt: v => pct(v)}},
      {label: 'Ingresos reales', data: iM.map(a => a.real), backgroundColor: ms.map((m, i) => alpha(C.real, dim.includes(i) ? .55 : 1)), borderRadius: 3, order: 1, _dimIdx: dim, pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside'}},
      {label: 'Costos de personal', data: cM.map(a => a.real), backgroundColor: ms.map((m, i) => alpha(C.accent, dim.includes(i) ? .55 : 1)), borderRadius: 3, order: 2, _dimIdx: dim, pill: {bg: '#fbead1', fg: '#6b4510', pos: 'inside', fgIn: '#4a2e05'}}]},
    options: baseOpts({datasets: {bar: {categoryPercentage: .7, barPercentage: .92}},
      scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}},
        y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => compact(v)}},
        y1: {position: 'right', min: 0, max: Math.max(.8, ...pr.filter(v => v != null)) * 1.2, grid: {display: false}, border: {display: false},
             ticks: {color: C.ppto, callback: v => nf0.format(v * 100) + '%'}}}})});
  mkChart('cMar', {type: 'bar', data: {labels: ms.map(lab), datasets: [
      {label: 'Margen real', data: ms.map((m, i) => dif(iM[i].real, cM[i].real)),
       backgroundColor: ms.map((m, i) => alpha(C.teal, dim.includes(i) ? .55 : 1)), borderRadius: 3, _dimIdx: dim, pill: {bg: '#d6ece7', fg: '#174a40', pos: 'inside'}},
      {label: 'Margen presupuestado', data: ms.map((m, i) => dif(iM[i].ppto, cM[i].ppto)),
       backgroundColor: ms.map((m, i) => alpha(C.ly, dim.includes(i) ? .55 : 1)), borderRadius: 3, _dimIdx: dim}]},
    options: baseOpts({datasets: {bar: {categoryPercentage: .7, barPercentage: .92}}})});
}

function resumenCuTable() {
  const row = cu => {
    const i = val('ing', S.anio, S.mes, cu), k = val('cos', S.anio, S.mes, cu), p = raw('per', S.anio, S.mes, cu), cm = costoMensual(S.anio, S.mes, cu);
    return {cu, ing: i.real, ingE: i.ppto && i.real != null ? i.real / i.ppto : null, cos: k.real, cosE: k.ppto && k.real != null ? k.real / k.ppto : null,
            part: i.real && k.real != null ? k.real / i.real : null, per: p.real, cpp: p.real && cm != null ? cm / p.real : null};
  };
  const rows = D.meta.cus.map(row), T = row(ALL_CU);
  const tr = (r, cls, name) => `<tr class="${cls}"><td>${name}</td><td>${r.cu === 'Staff Rectoría' ? 'n/a' : n0(r.ing)}</td>
    <td class="${cls === 'tot' || r.ingE == null ? '' : r.ingE >= 1 ? 'up' : 'down'}">${pct(r.ingE)}</td><td>${n0(r.cos)}</td>
    <td class="${cls === 'tot' || r.cosE == null ? '' : r.cosE <= 1 ? 'up' : 'down'}">${pct(r.cosE)}</td><td>${pct(r.part)}</td><td>${n0(r.per)}</td><td>${r.cpp == null ? '—' : nf1.format(r.cpp)}</td></tr>`;
  return `<table class="t"><thead><tr><th>Centro Universitario</th><th>Ingresos reales</th><th>% Ejec. ingresos</th><th>Costos de personal</th><th>% Ejec. costos</th><th>Costos / ingresos</th><th>Personal</th><th>Costo mensual por persona</th></tr></thead><tbody>
  ${rows.map(r => tr(r, r.cu === S.cu ? 'sel' : '', r.cu)).join('')}${tr(T, 'tot', 'Total sede')}</tbody></table>`;
}

/* ================= PÁGINA: PERSONAL ================= */
function pPersonal() {
  const ms = D.meta.meses;
  const cur = raw('per', S.anio, S.mes), ly = hasLY() ? raw('per', S.anio - 1, S.mes) : null;
  const cm = costoMensual(S.anio, S.mes), cpp = cur.real && cm != null ? cm / cur.real : null;
  const g = ly && ly.real && cur.real != null ? cur.real / ly.real - 1 : null;
  const dv = dif(cur.real, cur.ppto);

  $('#view').innerHTML = `
  <div class="note">La cantidad de personal no es acumulada: siempre se muestra la cifra reportada en el mes seleccionado. Revise junio 2026 y julio (ambos años), que en la base están muy por debajo de los demás meses.</div>
  <div class="grid g4">
    <div class="kpi big"><div class="t">Personal real</div><div class="v">${n0(cur.real)}</div><div class="d">${S.mes} ${S.anio} · ${esc(S.cu)}</div></div>
    <div class="kpi big"><div class="t">Presupuesto de planta</div><div class="v">${n0(cur.ppto)}</div>
      <div class="d">${dv == null ? 'Sin presupuesto en la base para este año' : `<span class="${dv <= 0 ? 'up' : 'down'}">${dv > 0 ? '+' : ''}${n0(dv)}</span> personas vs presupuesto`}</div></div>
    <div class="kpi big"><div class="t">Variación vs ${hasLY() ? S.anio - 1 : 'año anterior'}</div><div class="v ${g == null ? 'neu' : ''}">${g == null ? 'n/d' : pct(g, true)}</div>
      <div class="d">${ly && ly.real != null ? `${S.anio - 1}: <b>${n0(ly.real)}</b> personas` : 'Sin datos del año anterior'}</div></div>
    <div class="kpi big"><div class="t">Costo mensual por persona</div><div class="v">${cpp == null ? '—' : nf1.format(cpp)}<small>M</small></div>
      <div class="d">Costo ${S.per === 'acum' ? 'mensual promedio ene–' + shortM(S.mes).toLowerCase() : 'del mes'} ÷ personal</div></div>
  </div>
  <div class="grid g2">
    <div class="card"><h2 class="c">Personal por Centro Universitario · ${S.mes} ${S.anio}</h2>
      <div class="legend"><span><i style="background:${C.real}"></i>Real ${S.anio}</span>${hasLY() ? `<span><i style="background:${C.ly}"></i>${S.anio - 1}</span>` : ''}<span><i style="background:${C.ppto}"></i>Presupuesto</span></div>
      <div class="chart xl"><canvas id="cPcu"></canvas></div>
      <p class="sub" style="margin:6px 0 0">Haga clic en una barra para filtrar por ese Centro Universitario.</p></div>
    <div class="card"><h2 class="c">Tendencia mensual del personal · ${esc(S.cu)}</h2>
      <div class="legend"><span><i style="background:${C.real}"></i>Real ${S.anio}</span>${hasLY() ? `<span><i style="background:${C.ly}"></i>${S.anio - 1}</span>` : ''}<span><i style="background:${C.ppto}"></i>Presupuesto</span></div>
      <div class="chart xl"><canvas id="cPm"></canvas></div></div>
  </div>
  <div class="card"><h2 class="c">Personal y costo por persona por Centro Universitario · ${S.mes} ${S.anio}</h2><div class="tbl-wrap">${personalTable()}</div></div>`;

  const cus = D.meta.cus.map(c => ({cu: c, a: raw('per', S.anio, S.mes, c), l: hasLY() ? raw('per', S.anio - 1, S.mes, c) : null})).sort((x, y) => (y.a.real || 0) - (x.a.real || 0));
  const hi = cus.map(r => S.cu === ALL_CU || r.cu === S.cu ? 1 : .35);
  const dsC = [{label: `Real ${S.anio}`, data: cus.map(r => r.a.real), backgroundColor: hi.map(a => alpha(C.real, a)), borderRadius: 3, tipFmt: n0, pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: n0}}];
  if (hasLY()) dsC.push({label: `${S.anio - 1}`, data: cus.map(r => r.l.real), backgroundColor: hi.map(a => alpha(C.ly, a)), borderRadius: 3, tipFmt: n0});
  dsC.push({label: 'Presupuesto', data: cus.map(r => r.a.ppto), backgroundColor: hi.map(a => alpha(C.ppto, a * .85)), borderRadius: 3, tipFmt: n0});
  mkChart('cPcu', {type: 'bar', data: {labels: cus.map(r => r.cu), datasets: dsC},
    options: baseOpts({datasets: {bar: {categoryPercentage: .74, barPercentage: .92}},
      onClick: (e, els) => { if (els.length) { const c = cus[els[0].index].cu; S.cu = S.cu === c ? ALL_CU : c; render(); } },
      onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; },
      scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}, autoSkip: false, maxRotation: 40}},
               y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt}}}})});

  const dim = dimOf();
  const dsM = [{type: 'line', label: 'Presupuesto', data: ms.map(m => raw('per', S.anio, m).ppto), borderColor: C.ppto, backgroundColor: C.ppto, borderWidth: 2.5, pointRadius: 3, order: 0, tipFmt: n0, pill: {bg: C.ppto, pos: 'point', dy: -14, fmt: n0}},
    {label: `Real ${S.anio}`, data: ms.map(m => raw('per', S.anio, m).real), backgroundColor: ms.map((m, i) => alpha(C.real, dim.includes(i) ? .55 : 1)), borderRadius: 3, order: 1, _dimIdx: dim, tipFmt: n0, pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: n0, pos: 'inside'}}];
  if (hasLY()) dsM.push({label: `${S.anio - 1}`, data: ms.map(m => raw('per', S.anio - 1, m).real), backgroundColor: ms.map((m, i) => alpha(C.ly, dim.includes(i) ? .55 : 1)), borderRadius: 3, order: 2, tipFmt: n0, _dimIdx: dim, pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: n0, pos: 'inside', fgIn: '#10275e'}});
  mkChart('cPm', {type: 'bar', data: {labels: ms.map(lab), datasets: dsM},
    options: baseOpts({datasets: {bar: {categoryPercentage: .7, barPercentage: .92}}, scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}}, y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt}}}})});
}

function personalTable() {
  const row = cu => {
    const a = raw('per', S.anio, S.mes, cu), l = hasLY() ? raw('per', S.anio - 1, S.mes, cu).real : null, cm = costoMensual(S.anio, S.mes, cu);
    return {cu, real: a.real, ppto: a.ppto, ly: l, cpp: a.real && cm != null ? cm / a.real : null};
  };
  const rows = D.meta.cus.map(row).sort((a, b) => (b.real || 0) - (a.real || 0)), T = row(ALL_CU);
  const tr = (r, cls, name) => {
    const dv = dif(r.real, r.ppto);
    return `<tr class="${cls}"><td>${name}</td><td>${n0(r.real)}</td><td>${n0(r.ppto)}</td><td class="${cls === 'tot' || dv == null ? '' : dv <= 0 ? 'up' : 'down'}">${dv == null ? '—' : (dv > 0 ? '+' : '') + n0(dv)}</td>
      ${hasLY() ? `<td>${n0(r.ly)}</td><td>${pct(r.ly && r.real != null ? r.real / r.ly - 1 : null, true)}</td>` : ''}<td>${r.cpp == null ? '—' : nf1.format(r.cpp)}</td></tr>`;
  };
  return `<table class="t"><thead><tr><th>Centro Universitario</th><th>Real ${S.anio}</th><th>Presupuesto</th><th>Dif. vs presupuesto</th>${hasLY() ? `<th>Real ${S.anio - 1}</th><th>Var %</th>` : ''}<th>Costo mensual por persona (M$)</th></tr></thead>
  <tbody>${rows.map(r => tr(r, r.cu === S.cu ? 'sel' : '', r.cu)).join('')}${tr(T, 'tot', 'Total sede')}</tbody></table>`;
}

/* ================= PÁGINA: DETALLE ================= */
let sortK = null, sortDir = -1, lastDetail = [];
function pDetalle() {
  const ms = D.meta.meses, acum = S.per === 'acum', p = prevMes(S.mes);
  const prevOf = (src, r, keys) => src.find(x => x.anio === r.anio && x.mes === p && keys.every(k => x[k] === r[k]));
  const adj = (src, r, keys) => {
    if (acum) return {real: r.real, ppto: r.ppto};
    const q = p && prevOf(src, r, keys);
    return q ? {real: dif(r.real, q.real), ppto: dif(r.ppto, q.ppto)} : {real: null, ppto: null};
  };
  let rows = [];
  if (S.cat === ALL_CAT) D.ingresos_cu.filter(r => r.anio === S.anio && r.mes === S.mes && (S.cu === ALL_CU || r.cu === S.cu))
    .forEach(r => rows.push({mes: r.mes, anio: r.anio, cu: r.cu, tipo: 'Ingresos', concepto: 'Ingresos operacionales', ...adj(D.ingresos_cu, r, ['cu'])}));
  cosRows(S.anio, S.mes).forEach(r => rows.push({mes: r.mes, anio: r.anio, cu: r.cu, tipo: 'Costos de personal', concepto: r.cat, ...adj(D.costos, r, ['cu', 'cat'])}));
  perRows(S.anio, S.mes).forEach(r => { if (S.cat === ALL_CAT) rows.push({mes: r.mes, anio: r.anio, cu: r.cu, tipo: 'Personal', concepto: 'Cantidad de personas', real: r.real, ppto: r.ppto}); });
  rows.forEach(r => { r.var = dif(r.real, r.ppto); r.ejec = r.ppto && r.real != null ? r.real / r.ppto : null; });
  if (S.q) { const q = norm(S.q); rows = rows.filter(r => norm(`${r.mes} ${r.cu} ${r.tipo} ${r.concepto}`).includes(q)); }
  const tOrd = {'Ingresos': 0, 'Costos de personal': 1, 'Personal': 2};
  if (sortK) rows.sort((a, b) => { const x = a[sortK], y = b[sortK];
    return (typeof x === 'string' ? x.localeCompare(y) : (x ?? -Infinity) - (y ?? -Infinity)) * sortDir; });
  else rows.sort((a, b) => tOrd[a.tipo] - tOrd[b.tipo] || D.meta.cus.indexOf(a.cu) - D.meta.cus.indexOf(b.cu) || a.concepto.localeCompare(b.concepto));
  lastDetail = rows;
  const tR = sum(rows.filter(r => r.tipo === 'Ingresos'), 'real'), tC = sum(rows.filter(r => r.tipo === 'Costos de personal'), 'real');
  const cols = [['mes', 'Mes'], ['cu', 'Centro Universitario'], ['tipo', 'Tipo'], ['concepto', 'Concepto'], ['real', 'Real'], ['ppto', 'Presupuesto'], ['var', 'Variación'], ['ejec', '% Ejecución']];
  const fv = (r, v) => v == null ? '—' : r.tipo === 'Personal' ? n0(v) : nf1.format(v);
  $('#view').innerHTML = `${modeNote()}<div class="card">
    <div class="det-bar"><div class="info"><b>${rows.length}</b> registros · ${PER_TXT[S.per].toLowerCase()} · ${S.mes} ${S.anio}${S.q ? ` · búsqueda: “${esc(S.q)}”` : ''} · Ingresos: <b>${mon(tR)} M</b> · Costos de personal: <b>${mon(tC)} M</b></div>
      <button class="btn" id="btnCsv">⬇ Descargar CSV</button></div>
    <div class="tbl-wrap tbl-detail"><table class="t"><thead><tr>${cols.map(([k, l]) => `<th class="sort" data-k="${k}"${['cu','tipo','concepto'].includes(k) ? ' style="text-align:left"' : ''}>${l}${sortK === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows.length ? rows.map(r => `<tr><td>${r.mes} ${r.anio}</td><td style="text-align:left">${r.cu}</td><td style="text-align:left">${r.tipo}</td><td style="text-align:left">${esc(r.concepto)}</td>
      <td>${fv(r, r.real)}</td><td>${fv(r, r.ppto)}</td>
      <td class="${r.var == null ? '' : (r.tipo === 'Ingresos' ? r.var >= 0 : r.var <= 0) ? 'up' : 'down'}">${fv(r, r.var)}</td><td>${pct(r.ejec)}</td></tr>`).join('')
      : `<tr><td colspan="8" style="text-align:center;padding:24px;color:#6b7a93">Sin registros para los filtros seleccionados.</td></tr>`}</tbody></table></div>
    <p class="sub" style="margin:10px 0 0">Ingresos y costos en millones de pesos (${acum ? 'acumulado del año a la fecha' : 'ejecución del mes'}); personal en número de personas. Ingresos por CU según la hoja “INGRESOS X SEDE”, pendiente de validación de encabezados según el diccionario de la base.</p></div>`;
  document.querySelectorAll('th.sort').forEach(th => th.onclick = () => { const k = th.dataset.k; sortDir = sortK === k ? -sortDir : (['real', 'ppto', 'var', 'ejec'].includes(k) ? -1 : 1); sortK = k; render(); });
  $('#btnCsv').onclick = downloadCsv;
}
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function downloadCsv() {
  const h = ['Mes', 'Año', 'Centro Universitario', 'Tipo', 'Concepto', 'Real', 'Presupuesto', 'Variación', '% Ejecución', 'Modo'];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const num = v => v == null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ',');
  const lines = [h.map(q).join(';'), ...lastDetail.map(r => [q(r.mes), r.anio, q(r.cu), q(r.tipo), q(r.concepto), num(r.real), num(r.ppto), num(r.var), r.ejec == null ? '' : num(r.ejec * 100), q(PER_TXT[S.per])].join(';'))];
  const blob = new Blob(['﻿' + lines.join('\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `detalle_financiero_STH_${S.mes}_${S.anio}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------------- Arranque ---------------- */
function boot(data) {
  D = data; S = defaults();
  Chart.defaults.font.family = "'IBM Plex Sans', system-ui, sans-serif";
  Chart.defaults.font.size = 12; Chart.defaults.color = C.txt;
  initControls(); render();
}
if (window.__DATA__) boot(window.__DATA__);
else fetch('data.json', {cache: 'no-store'}).then(r => r.json()).then(boot)
  .catch(e => { $('#view').innerHTML = `<div class="note">No se pudo cargar <b>data.json</b>. Si abre el archivo localmente, use un servidor (por ejemplo, GitHub Pages). Detalle: ${esc(e.message)}</div>`; });
})();
