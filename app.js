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
  personal:'Personal por Centro Universitario', comparativo:'Comparativo entre años', detalle:'Detalle de datos'};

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

/* ---------------- Datos ----------------
   La base puede traer cifras ACUMULADAS del año (enero → mes) o MENSUALES (selector "Cifras de la base").
   · mval: valor del mes (acumulada: acumulado del mes − acumulado del mes anterior; mensual: valor tal cual)
   · cval: valor acumulado hasta el mes (acumulada: valor tal cual; mensual: suma desde el primer mes de la base)
   · Vista "suma": suma de los meses seleccionados (p. ej. abril + mayo).
   · Vista "acum": acumulado hasta el último mes seleccionado.
   · Personal (cantidad de personas) no se suma: se promedia en la vista "suma". */
const MNUM = {Enero:1,Febrero:2,Marzo:3,Abril:4,Mayo:5,Junio:6,Julio:7,Agosto:8,Septiembre:9,Octubre:10,Noviembre:11,Diciembre:12};
const sum = (rows, k) => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
const hasK = (rows, k) => rows.some(r => r[k] != null);
function agg(rows) { return {real: hasK(rows,'real') ? sum(rows,'real') : null, ppto: hasK(rows,'ppto') ? sum(rows,'ppto') : null}; }
const dif = (a, b) => a == null || b == null ? null : a - b;
const NUL = {real: null, ppto: null};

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
  if (!mes) return NUL;
  return agg(kind === 'ing' ? ingRows(anio, mes, cu) : kind === 'cos' ? cosRows(anio, mes, cu, cat) : perRows(anio, mes, cu));
}
const prevMes = mes => { const i = D.meta.meses.indexOf(mes), p = D.meta.meses[i - 1]; return p && MNUM[p] === MNUM[mes] - 1 ? p : null; };
const isAcumBase = () => S.base === 'acum';
function mval(kind, anio, mes, cu = S.cu, cat = S.cat) {
  const a = raw(kind, anio, mes, cu, cat);
  if (kind === 'per' || !isAcumBase()) return a;
  const p = prevMes(mes); if (!p) return NUL;
  const b = raw(kind, anio, p, cu, cat);
  return {real: dif(a.real, b.real), ppto: dif(a.ppto, b.ppto)};
}
function cval(kind, anio, mes, cu = S.cu, cat = S.cat) {
  if (kind === 'per' || isAcumBase()) return raw(kind, anio, mes, cu, cat);
  const ms = D.meta.meses.slice(0, D.meta.meses.indexOf(mes) + 1);
  const xs = ms.map(m => raw(kind, anio, m, cu, cat));
  return {real: hasK(xs, 'real') ? sum(xs, 'real') : null, ppto: hasK(xs, 'ppto') ? sum(xs, 'ppto') : null};
}
const selMeses = () => D.meta.meses.filter(m => S.meses.includes(m));   // en orden cronológico
const lastSel = () => { const s = selMeses(); return s[s.length - 1]; };
/* valor del periodo seleccionado */
function valP(kind, anio, cu = S.cu, cat = S.cat, months = selMeses()) {
  if (S.vista === 'acum') return cval(kind, anio, months[months.length - 1], cu, cat);
  const xs = months.map(m => mval(kind, anio, m, cu, cat));
  const out = {real: hasK(xs, 'real') ? sum(xs, 'real') : null, ppto: hasK(xs, 'ppto') ? sum(xs, 'ppto') : null};
  if (kind === 'per') {   // personal: promedio de los meses con dato
    const nr = xs.filter(x => x.real != null).length, np = xs.filter(x => x.ppto != null).length;
    out.real = nr ? out.real / nr : null; out.ppto = np ? out.ppto / np : null;
  }
  return out;
}
/* valor de un mes para las series de los gráficos, según la vista */
const serie = (kind, anio, m, cu = S.cu, cat = S.cat) => S.vista === 'acum' ? cval(kind, anio, m, cu, cat) : mval(kind, anio, m, cu, cat);
/* número de meses que cubre el valor del periodo (para promedios y costo por persona) */
function nMesesP() {
  if (S.vista === 'suma') return selMeses().filter(m => isAcumBase() ? prevMes(m) : true).length || null;
  const last = lastSel();
  return isAcumBase() ? MNUM[last] : D.meta.meses.indexOf(last) + 1;
}
const hasLY = (anio = S.anio) => D.meta.anios.includes(anio - 1);
function baseOf(kind, anio, cu = S.cu, cat = S.cat) {
  if (S.comp === 'ly') return hasLY(anio) ? valP(kind, anio - 1, cu, cat).real : null;
  return valP(kind, anio, cu, cat).ppto;
}
function mesesTxt(months = selMeses()) {
  const ms = D.meta.meses, idx = months.map(m => ms.indexOf(m));
  if (months.length === 1) return months[0];
  if (months.length === ms.length) return `${shortM(months[0])}–${shortM(months[months.length - 1])}`;
  const contiguous = idx.every((v, i) => i === 0 || v === idx[i - 1] + 1);
  return contiguous ? `${shortM(months[0])}–${shortM(months[months.length - 1])}` : months.map(shortM).join(' + ');
}
function periodLabel(anio = S.anio) {
  const desde = isAcumBase() ? 'ene' : shortM(D.meta.meses[0]).toLowerCase();
  return S.vista === 'acum' ? `acumulado ${desde}–${shortM(lastSel()).toLowerCase()} ${anio}` : `${mesesTxt()} ${anio}`;
}
const VISTA_TXT = {suma: 'Suma de meses', acum: 'Acumulado del año'};
function modeNote() {
  if (S.vista === 'suma' && isAcumBase() && selMeses().some(m => !prevMes(m)))
    return `<div class="note">Con cifras acumuladas, el valor de cada mes se obtiene restando el acumulado del mes anterior. <b>${selMeses().filter(m => !prevMes(m)).join(', ')}</b> es el primer mes de la base y no tiene valor mensual, por eso no entra en la suma. Si sus cifras ya son mensuales, cambie “Cifras de la base” a <b>Mensuales</b> en la barra lateral.</div>`;
  return '';
}

/* ---------------- Controles ---------------- */
function initControls() {
  const m = D.meta;
  $('#chipsMes').innerHTML = m.meses.map(x => `<button class="chip" data-mes="${x}">${shortM(x)}</button>`).join('');
  $('#chipsAnio').innerHTML = m.anios.map(a => `<button class="chip" data-anio="${a}">${a}</button>`).join('');
  $('#fCu').innerHTML = [ALL_CU, ...m.cus].map(c => `<option>${c}</option>`).join('');
  $('#fCat').innerHTML = [ALL_CAT, ...m.categorias].map(c => `<option>${c}</option>`).join('');

  $('#chipsMes').onclick = e => {
    const b = e.target.closest('[data-mes]'); if (!b) return;
    const mes = b.dataset.mes;
    if (S.vista === 'acum') S.meses = [mes];
    else if (S.meses.includes(mes)) { if (S.meses.length > 1) S.meses = S.meses.filter(x => x !== mes); }
    else S.meses = [...S.meses, mes];
    render();
  };
  $('#mesTodos').onclick = () => { S.vista = 'suma'; S.meses = m.meses.slice(); render(); };
  $('#mesUno').onclick = () => { S.meses = [lastSel()]; render(); };
  $('#chipsAnio').onclick = e => { const b = e.target.closest('[data-anio]'); if (b) { S.anio = +b.dataset.anio; render(); } };
  $('#segVista').onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; S.vista = b.dataset.v; if (S.vista === 'acum') S.meses = [lastSel()]; render(); };
  $('#segComp').onclick = e => { const b = e.target.closest('[data-c]'); if (b) { S.comp = b.dataset.c; render(); } };
  $('#nav').onclick = e => { const b = e.target.closest('[data-page]'); if (b) { S.page = b.dataset.page; $('#sidebar').classList.remove('open'); render(); window.scrollTo(0, 0); } };
  $('#fCu').onchange = e => { S.cu = e.target.value; render(); };
  $('#fCat').onchange = e => { S.cat = e.target.value; render(); };
  $('#fBase').onchange = e => { S.base = e.target.value; render(); };
  let t; $('#fQ').oninput = e => { clearTimeout(t); t = setTimeout(() => { S.q = e.target.value.trim(); if (S.q && S.page !== 'detalle') S.page = 'detalle'; render(); }, 220); };
  $('#btnReset').onclick = () => { S = defaults(); $('#fQ').value = ''; render(); };
  $('#burger').onclick = () => $('#sidebar').classList.toggle('open');
  $('#sbFoot').innerHTML = `Cifras en <b>${m.unidad.toLowerCase()}</b>.<br>Meses disponibles: ${m.meses.map(shortM).join(', ')} · Años: ${m.anios.join(' y ')}.<br>Fuente: ${esc(m.fuente)}.`;
  $('#foot').innerHTML = `UNIMINUTO · Sede Tolima-Huila · Dirección de Desarrollo Estratégico — datos agregados, actualizados el ${m.generado}.`;
}
function defaults() {
  const m = D.meta;
  return {page: 'resumen', meses: [m.meses[m.meses.length - 1]], anio: Math.max(...m.anios), vista: 'acum',
          base: m.base_tipo || 'acum', cu: ALL_CU, cat: ALL_CAT, comp: 'ppto', q: '', cmpMet: 'ing'};
}
function syncControls() {
  const sel = selMeses(), acum = S.vista === 'acum', iLast = D.meta.meses.indexOf(lastSel());
  document.querySelectorAll('#chipsMes .chip').forEach((b, i) => {
    b.textContent = `${shortM(b.dataset.mes)} ${String(S.anio).slice(2)}`;
    b.classList.toggle('on', sel.includes(b.dataset.mes));
    b.classList.toggle('in', acum && i < iLast);
  });
  $('#mesHint').textContent = acum ? 'Elija el mes de corte; se acumula desde el inicio del año.' : 'Haga clic en varios meses para sumarlos (p. ej. Abr + May).';
  document.querySelectorAll('#chipsAnio .chip').forEach(b => b.classList.toggle('on', +b.dataset.anio === S.anio));
  document.querySelectorAll('#segVista button').forEach(b => b.classList.toggle('on', b.dataset.v === S.vista));
  document.querySelectorAll('#segComp button').forEach(b => {
    b.classList.toggle('on', b.dataset.c === S.comp);
    if (b.dataset.c === 'ly') b.textContent = hasLY() ? `Año anterior (${S.anio - 1})` : 'Año anterior';
  });
  document.querySelectorAll('#nav button').forEach(b => b.classList.toggle('active', b.dataset.page === S.page));
  $('#fCu').value = S.cu; $('#fCat').value = S.cat; $('#fBase').value = S.base;
  $('#pageTitle').textContent = TITULOS[S.page];
  const compTxt = S.comp === 'ly' ? `Año anterior${hasLY() ? ' (' + (S.anio - 1) + ')' : ''}` : 'Presupuesto';
  $('#crumbs').innerHTML = [
    `Centro Universitario: <b>${esc(S.cu)}</b>`, `Categoría: <b>${esc(S.cat)}</b>`,
    `Periodo: <b>${VISTA_TXT[S.vista]} · ${S.vista === 'acum' ? 'a ' + lastSel() : mesesTxt()} ${S.page === 'comparativo' ? '' : S.anio}</b>`,
    S.page === 'comparativo' ? `Años: <b>${cmpYears().join(' vs ')}</b>` : `Comparación: <b>${compTxt}</b>`, `Unidad: <b>millones de pesos</b>`
  ].join(' &nbsp;·&nbsp; ');
}

/* ---------------- Render principal ---------------- */
function render() {
  charts.forEach(c => c.destroy()); charts = [];
  if (!S.meses.length) S.meses = [D.meta.meses[D.meta.meses.length - 1]];
  syncControls();
  ({resumen: pResumen, ingresos: () => pAnalisis('ing'), costos: () => pAnalisis('cos'),
    personal: pPersonal, comparativo: pComparativo, detalle: pDetalle})[S.page]();
}

const lab = m => `${shortM(m)} ${String(S.anio).slice(2)}`;
const dimOf = () => D.meta.meses.map((m, i) => S.meses.includes(m) ? -1 : i).filter(i => i >= 0);
const parenN = v => v == null ? '—' : v < 0 ? `(${n0(-v)})` : n0(v);
const parenP = v => v == null || !isFinite(v) ? '—' : v < 0 ? `(${nf1.format(-v * 100)}%)` : nf1.format(v * 100) + '%';
const vistaTxt = () => S.vista === 'acum' ? 'acumulado' : 'mensual';

/* ================= PÁGINA: ANÁLISIS (ingresos / costos) ================= */
function pAnalisis(kind) {
  const isIng = kind === 'ing';
  const good = d => isIng ? d >= 0 : d <= 0;          // ingresos: por encima es bueno; costos: por debajo es bueno
  const name = isIng ? 'Ingresos' : 'Costos de personal';
  const ms = D.meta.meses, acum = S.vista === 'acum', sel = selMeses();
  const compTxt = S.comp === 'ly' ? `año anterior` : 'presupuesto';

  if (isIng && S.cu === 'Staff Rectoría') {
    $('#view').innerHTML = `<div class="note">“Staff Rectoría” no registra ingresos propios: en la base, esa fila corresponde al consolidado de la sede. Seleccione otro Centro Universitario o “Todos”.</div>`;
    return;
  }
  const cur = valP(kind, S.anio);
  const ly = hasLY() ? valP(kind, S.anio - 1) : null;
  const base = baseOf(kind, S.anio);
  const d = dif(cur.real, base), dp = d != null && base ? d / base : null;
  const ejec = cur.ppto ? cur.real / cur.ppto : null;
  const gap = dif(cur.ppto, cur.real);
  const gLY = ly && ly.real && cur.real != null ? cur.real / ly.real - 1 : null;
  const ytd = cval(kind, S.anio, lastSel());
  const nYtd = isAcumBase() ? MNUM[lastSel()] : ms.indexOf(lastSel()) + 1;
  const runRate = ytd.real != null ? ytd.real / nYtd : null;
  const proy = runRate != null && isAcumBase() ? runRate * 12 : null;
  const cls = v => v == null ? 'neu' : good(v) ? 'up' : 'down';
  const arrow = v => v == null ? '' : v >= 0 ? '▲' : '▼';

  const monthly = ms.map(m => {
    const a = serie(kind, S.anio, m), l = hasLY() ? serie(kind, S.anio - 1, m).real : null;
    const b = S.comp === 'ly' ? l : a.ppto;
    return {mes: m, real: a.real, ppto: a.ppto, ly: l, base: b, dv: dif(a.real, b)};
  });
  const tot = {real: cur.real, base};
  const dimIdx = dimOf();
  const catNote = isIng && S.cat !== ALL_CAT ? `<div class="note">El filtro de categoría aplica solo a costos de personal; los ingresos se muestran sin ese filtro.</div>` : '';

  $('#view').innerHTML = `${catNote}${modeNote()}
  <div class="grid g-an">
    <div class="card a-sum">
      <h2>Resumen financiero · ${name} · ${periodLabel()}</h2>
      <div class="kpis">
        <div class="kpi"><div class="t">${acum ? 'Real acumulado' : sel.length > 1 ? `Real ${mesesTxt()}` : 'Real del mes'}</div>
          <div class="v">${mon(cur.real)}<small>M</small></div>
          <div class="d"><span class="${cls(d)}">${arrow(d)} ${pct(dp, true)}</span> vs ${compTxt}<br>de <b>${mon(base)} M</b></div></div>
        <div class="kpi"><div class="t">Ejecución presupuestal</div>
          <div class="v">${pct(ejec)}</div>
          <div class="d">${gap == null ? 'Sin presupuesto' : gap >= 0 ? `<b>${mon(gap)} M</b> por debajo del presupuesto` : `<b>${mon(-gap)} M</b> por encima del presupuesto`}</div>
          <div class="bar"><i style="width:${Math.min(100, (ejec || 0) * 100)}%;background:${ejec == null ? '#ccc' : good(cur.real - cur.ppto) ? C.ok : C.bad}"></i></div></div>
        <div class="kpi"><div class="t">${S.anio} vs ${hasLY() ? S.anio - 1 : 'año anterior'}</div>
          <div class="v ${gLY == null ? 'neu' : cls(gLY)}">${gLY == null ? 'n/d' : pct(gLY, true)}</div>
          <div class="d">${ly && ly.real != null ? `Mismo periodo ${S.anio - 1}: <b>${mon(ly.real)} M</b>` : 'Sin datos del año anterior en la base'}</div></div>
        <div class="kpi"><div class="t">${proy != null ? 'Proyección a diciembre' : 'Promedio mensual'}</div>
          <div class="v">${mon(proy != null ? proy : runRate)}<small>M</small></div>
          <div class="d">Ritmo de <b>${mon(runRate)} M</b> por mes<br>(promedio ${isAcumBase() ? 'ene' : shortM(ms[0]).toLowerCase()}–${shortM(lastSel()).toLowerCase()})</div></div>
      </div>
    </div>
    <div class="card a-var">
      <h2 class="c">Variación vs ${compTxt} por mes · ${vistaTxt()}</h2>
      <div class="chart">${monthly.some(r => r.dv != null) ? '<canvas id="cVar"></canvas>' : '<div class="empty">Sin datos para comparar.</div>'}</div>
    </div>
    <div class="card a-tab">
      <h2 class="c">${name} por mes · ${S.anio} (${vistaTxt()})</h2>
      <div class="tbl-wrap"><table class="t">
        <thead><tr><th>Mes</th><th>Real</th><th>${S.comp === 'ly' ? `Real ${S.anio - 1}` : 'Presupuesto'}</th><th>$ Var</th><th>% Var</th></tr></thead>
        <tbody>${monthly.map(r => {
          const mark = r.dv == null ? '' : good(r.dv) ? '<span class="ok">✓</span>' : '<span class="ko">✗</span>';
          return `<tr class="${S.meses.includes(r.mes) ? 'sel' : ''}"><td>${r.mes} ${S.anio}</td><td>${n0(r.real)}</td><td>${n0(r.base)}</td>
            <td>${parenN(r.dv)}${mark}</td><td>${parenP(r.base ? r.dv / r.base : null)}</td></tr>`;
        }).join('')}
        <tr class="tot"><td>${acum ? `Acumulado a ${shortM(lastSel()).toLowerCase()}` : `Total ${mesesTxt()}`}</td><td>${n0(tot.real)}</td><td>${n0(tot.base)}</td>
          <td>${parenN(dif(tot.real, tot.base))}</td><td>${parenP(tot.base ? (tot.real - tot.base) / tot.base : null)}</td></tr></tbody>
      </table></div>
      <p class="sub" style="margin:10px 0 0">✓ = favorable (${isIng ? 'ingreso igual o superior' : 'costo igual o inferior'} a la comparación). Filas resaltadas: meses seleccionados. Cifras en millones de pesos.
        ${acum ? 'Cada fila es el acumulado del año hasta ese mes.' : 'Cada fila es el valor del mes; el total suma los meses seleccionados.'}</p>
    </div>
  </div>

  <div class="card" style="margin-bottom:14px">
    <h2 class="c">Tendencia de ${name.toLowerCase()} por mes · ${acum ? 'acumulado del año' : 'valor mensual'}</h2>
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
      backgroundColor: monthly.map((r, i) => alpha(r.dv == null ? '#999999' : good(r.dv) ? C.ok : C.bad, dimIdx.includes(i) ? .45 : 1)),
      borderRadius: 3, maxBarThickness: 46, _dimIdx: dimIdx,
      pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: v => v < 0 ? `(${compact(-v)})` : compact(v)}}]},
    options: baseOpts({scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}},
      y: {grid: {color: C.grid}, border: {display: false}, title: {display: true, text: `$ Var vs ${compTxt}`, font: {weight: 700}},
          ticks: {color: C.txt, callback: v => v < 0 ? `(${compact(-v)})` : compact(v)}}}})});

  const ds = [{type: 'line', label: 'Presupuesto', data: monthly.map(r => r.ppto), borderColor: C.ppto, backgroundColor: C.ppto,
      borderWidth: 2.5, pointRadius: 3, tension: .25, order: 0, spanGaps: true, pill: {bg: C.ppto, pos: 'point', dy: -15}},
    {label: `Real ${S.anio}`, data: monthly.map(r => r.real), backgroundColor: ms.map((m, i) => alpha(C.real, dimIdx.includes(i) ? .45 : 1)),
      borderRadius: 3, order: 1, _dimIdx: dimIdx, pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside'}}];
  if (hasLY()) ds.push({label: `Real ${S.anio - 1}`, data: monthly.map(r => r.ly), backgroundColor: ms.map((m, i) => alpha(C.ly, dimIdx.includes(i) ? .45 : 1)),
      borderRadius: 3, order: 2, _dimIdx: dimIdx, pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside', fgIn: '#10275e'}});
  mkChart('cTrend', {type: 'bar', data: {labels: ms.map(lab), datasets: ds},
    options: baseOpts({datasets: {bar: {categoryPercentage: .72, barPercentage: .92}}})});

  const cus = D.meta.cus.filter(c => !(isIng && c === 'Staff Rectoría'));
  const byCu = cus.map(c => ({cu: c, ...valP(kind, S.anio, c, S.cat)})).sort((a, b) => (b.real || 0) - (a.real || 0));
  horizBar('cCu', byCu.map(r => r.cu), byCu.map(r => r.real), byCu.map(r => r.ppto), S.cu, l => { S.cu = S.cu === l ? ALL_CU : l; render(); });
  if (!isIng) {
    const byCat = D.meta.categorias.map(c => ({cat: c, ...valP('cos', S.anio, S.cu, c)})).sort((a, b) => (b.real || 0) - (a.real || 0));
    horizBar('cCat', byCat.map(r => r.cat), byCat.map(r => r.real), byCat.map(r => r.ppto), S.cat, l => { S.cat = S.cat === l ? ALL_CAT : l; render(); });
  }
}

function horizBar(id, labels, real, ppto, selected, onPick, names = ['Real', 'Presupuesto'], colors = [C.real, C.ppto]) {
  const allSel = selected === ALL_CU || selected === ALL_CAT;
  const hi = labels.map(l => allSel || l === selected ? 1 : .35);
  mkChart(id, {type: 'bar', data: {labels, datasets: [
      {label: names[0], data: real, backgroundColor: hi.map(a => alpha(colors[0], a)), borderRadius: 3, pill: {bg: '#dbe8fb', fg: '#1c2b4d'}},
      {label: names[1], data: ppto, backgroundColor: hi.map(a => alpha(colors[1], a * .85)), borderRadius: 3}]},
    options: baseOpts({indexAxis: 'y', layout: {padding: {right: 54}},
      datasets: {bar: {categoryPercentage: .74, barPercentage: .9}},
      onClick: (e, els) => { if (els.length && onPick) onPick(labels[els[0].index]); },
      onHover: (e, els) => { e.native.target.style.cursor = els.length && onPick ? 'pointer' : 'default'; },
      scales: {x: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => compact(v)}},
               y: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}}}})});
}

function cuExecTable(kind) {
  const isIng = kind === 'ing';
  const okE = e => isIng ? e >= 1 : e <= 1, okG = g => isIng ? g >= 0 : g <= 0;
  const cus = D.meta.cus.filter(c => !(isIng && c === 'Staff Rectoría'));
  const rows = cus.map(c => ({cu: c, ...valP(kind, S.anio, c, S.cat), ly: hasLY() ? valP(kind, S.anio - 1, c, S.cat).real : null}))
    .sort((a, b) => (b.real || 0) - (a.real || 0));
  const T = valP(kind, S.anio, ALL_CU, S.cat), TL = hasLY() ? valP(kind, S.anio - 1, ALL_CU, S.cat).real : null;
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
function costoMensual(anio, cu = S.cu) {
  const n = nMesesP(); const c = valP('cos', anio, cu, ALL_CAT).real;
  return c == null || !n ? null : c / n;
}
function pResumen() {
  const ms = D.meta.meses;
  const ing = valP('ing', S.anio), cos = valP('cos', S.anio), per = valP('per', S.anio);
  const ingLY = hasLY() ? valP('ing', S.anio - 1) : null, cosLY = hasLY() ? valP('cos', S.anio - 1) : null;
  const part = ing.real ? cos.real / ing.real : null, partP = ing.ppto ? cos.ppto / ing.ppto : null;
  const margen = dif(ing.real, cos.real);
  const cm = costoMensual(S.anio), cpp = per.real && cm != null ? cm / per.real : null;
  const noIng = S.cu === 'Staff Rectoría';
  const vs = (a, b, inv) => {
    if (a == null || !b) return '<span class="neu">sin comparación</span>';
    const v = a / b - 1, ok = inv ? v <= 0 : v >= 0;
    return `<span class="${ok ? 'up' : 'down'}">${v >= 0 ? '▲' : '▼'} ${pct(v, true)}</span>`;
  };
  const sfx = ` · ${S.vista === 'acum' ? 'acumulado' : mesesTxt()}`;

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
    <div class="kpi big"><div class="t">Personal${S.vista === 'suma' && selMeses().length > 1 ? ' (promedio)' : ''}</div><div class="v">${n0(per.real)}</div>
      <div class="d">Presupuesto planta: <b>${n0(per.ppto)}</b><br>Costo mensual por persona: <b>${cpp == null ? '—' : nf1.format(cpp)} M</b></div></div>
  </div>

  <div class="grid g2" style="grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)">
    <div class="card"><h2 class="c">Ingresos vs costos de personal · ${S.anio} (${vistaTxt()})</h2>
      <div class="legend"><span><i style="background:${C.real}"></i>Ingresos reales</span><span><i style="background:${C.accent}"></i>Costos de personal</span><span><i style="background:${C.ppto}"></i>% Participación</span></div>
      <div class="chart xl"><canvas id="cMix"></canvas></div></div>
    <div class="card"><h2 class="c">Margen después de personal · ${S.anio} (${vistaTxt()})</h2>
      <div class="legend"><span><i style="background:${C.teal}"></i>Real</span><span><i style="background:${C.ly}"></i>Presupuestado</span></div>
      <div class="chart xl"><canvas id="cMar"></canvas></div></div>
  </div>

  <div class="card"><h2 class="c">Indicadores por Centro Universitario · ${periodLabel()}</h2>
    <div class="tbl-wrap">${resumenCuTable()}</div>
    <p class="sub" style="margin:8px 0 0">Ingresos y costos en millones de pesos. Personal: ${S.vista === 'suma' && selMeses().length > 1 ? 'promedio de los meses seleccionados' : 'cantidad reportada en ' + lastSel()}. Costo por persona: costo mensual promedio del periodo ÷ personal.</p></div>`;

  const dim = dimOf();
  const iM = ms.map(m => serie('ing', S.anio, m)), cM = ms.map(m => serie('cos', S.anio, m));
  const pr = ms.map((m, i) => iM[i].real && cM[i].real != null ? cM[i].real / iM[i].real : null);
  mkChart('cMix', {type: 'bar', data: {labels: ms.map(lab), datasets: [
      {type: 'line', label: '% Participación', data: pr, yAxisID: 'y1', borderColor: C.ppto, backgroundColor: C.ppto, borderWidth: 2.5,
       pointRadius: 3, tension: .25, order: 0, spanGaps: true, tipFmt: v => pct(v), pill: {bg: C.ppto, pos: 'point', dy: -14, fmt: v => pct(v)}},
      {label: 'Ingresos reales', data: iM.map(a => a.real), backgroundColor: ms.map((m, i) => alpha(C.real, dim.includes(i) ? .45 : 1)), borderRadius: 3, order: 1, _dimIdx: dim, pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside'}},
      {label: 'Costos de personal', data: cM.map(a => a.real), backgroundColor: ms.map((m, i) => alpha(C.accent, dim.includes(i) ? .45 : 1)), borderRadius: 3, order: 2, _dimIdx: dim, pill: {bg: '#fbead1', fg: '#6b4510', pos: 'inside', fgIn: '#4a2e05'}}]},
    options: baseOpts({datasets: {bar: {categoryPercentage: .7, barPercentage: .92}},
      scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}},
        y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => compact(v)}},
        y1: {position: 'right', min: 0, max: Math.max(.8, ...pr.filter(v => v != null)) * 1.2, grid: {display: false}, border: {display: false},
             ticks: {color: C.ppto, callback: v => nf0.format(v * 100) + '%'}}}})});
  mkChart('cMar', {type: 'bar', data: {labels: ms.map(lab), datasets: [
      {label: 'Margen real', data: ms.map((m, i) => dif(iM[i].real, cM[i].real)),
       backgroundColor: ms.map((m, i) => alpha(C.teal, dim.includes(i) ? .45 : 1)), borderRadius: 3, _dimIdx: dim, pill: {bg: '#d6ece7', fg: '#174a40', pos: 'inside'}},
      {label: 'Margen presupuestado', data: ms.map((m, i) => dif(iM[i].ppto, cM[i].ppto)),
       backgroundColor: ms.map((m, i) => alpha(C.ly, dim.includes(i) ? .45 : 1)), borderRadius: 3, _dimIdx: dim}]},
    options: baseOpts({datasets: {bar: {categoryPercentage: .7, barPercentage: .92}}})});
}

function resumenCuTable() {
  const row = cu => {
    const i = valP('ing', S.anio, cu), k = valP('cos', S.anio, cu), p = valP('per', S.anio, cu), cm = costoMensual(S.anio, cu);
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
  const cur = valP('per', S.anio), ly = hasLY() ? valP('per', S.anio - 1) : null;
  const cm = costoMensual(S.anio), cpp = cur.real && cm != null ? cm / cur.real : null;
  const g = ly && ly.real && cur.real != null ? cur.real / ly.real - 1 : null;
  const dv = dif(cur.real, cur.ppto);
  const prom = S.vista === 'suma' && selMeses().length > 1;
  const per = prom ? mesesTxt() + ' ' + S.anio + ' (promedio)' : lastSel() + ' ' + S.anio;

  $('#view').innerHTML = `
  <div class="note">La cantidad de personal no se suma entre meses: al agrupar varios meses se muestra el <b>promedio</b>, y en la vista acumulada, la cifra del mes de corte. Revise junio 2026 y julio (ambos años), que en la base están muy por debajo de los demás meses.</div>
  <div class="grid g4">
    <div class="kpi big"><div class="t">Personal real${prom ? ' (promedio)' : ''}</div><div class="v">${n0(cur.real)}</div><div class="d">${per} · ${esc(S.cu)}</div></div>
    <div class="kpi big"><div class="t">Presupuesto de planta</div><div class="v">${n0(cur.ppto)}</div>
      <div class="d">${dv == null ? 'Sin presupuesto en la base para este año' : `<span class="${dv <= 0 ? 'up' : 'down'}">${dv > 0 ? '+' : ''}${n0(dv)}</span> personas vs presupuesto`}</div></div>
    <div class="kpi big"><div class="t">${S.anio} vs ${hasLY() ? S.anio - 1 : 'año anterior'}</div><div class="v ${g == null ? 'neu' : ''}">${g == null ? 'n/d' : pct(g, true)}</div>
      <div class="d">${ly && ly.real != null ? `${S.anio - 1}: <b>${n0(ly.real)}</b> personas` : 'Sin datos del año anterior'}</div></div>
    <div class="kpi big"><div class="t">Costo mensual por persona</div><div class="v">${cpp == null ? '—' : nf1.format(cpp)}<small>M</small></div>
      <div class="d">Costo mensual promedio del periodo ÷ personal</div></div>
  </div>
  <div class="grid g2">
    <div class="card"><h2 class="c">Personal por Centro Universitario · ${per}</h2>
      <div class="legend"><span><i style="background:${C.real}"></i>Real ${S.anio}</span>${hasLY() ? `<span><i style="background:${C.ly}"></i>${S.anio - 1}</span>` : ''}<span><i style="background:${C.ppto}"></i>Presupuesto</span></div>
      <div class="chart xl"><canvas id="cPcu"></canvas></div>
      <p class="sub" style="margin:6px 0 0">Haga clic en una barra para filtrar por ese Centro Universitario.</p></div>
    <div class="card"><h2 class="c">Tendencia mensual del personal · ${esc(S.cu)}</h2>
      <div class="legend"><span><i style="background:${C.real}"></i>Real ${S.anio}</span>${hasLY() ? `<span><i style="background:${C.ly}"></i>${S.anio - 1}</span>` : ''}<span><i style="background:${C.ppto}"></i>Presupuesto</span></div>
      <div class="chart xl"><canvas id="cPm"></canvas></div></div>
  </div>
  <div class="card"><h2 class="c">Personal y costo por persona por Centro Universitario · ${per}</h2><div class="tbl-wrap">${personalTable()}</div></div>`;

  const cus = D.meta.cus.map(c => ({cu: c, a: valP('per', S.anio, c), l: hasLY() ? valP('per', S.anio - 1, c) : null})).sort((x, y) => (y.a.real || 0) - (x.a.real || 0));
  const hi = cus.map(r => S.cu === ALL_CU || r.cu === S.cu ? 1 : .35);
  const dsC = [{label: `Real ${S.anio}`, data: cus.map(r => r.a.real), backgroundColor: hi.map(a => alpha(C.real, a)), borderRadius: 3, tipFmt: n0, pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: n0}}];
  if (hasLY()) dsC.push({label: `${S.anio - 1}`, data: cus.map(r => r.l.real), backgroundColor: hi.map(a => alpha(C.ly, a)), borderRadius: 3, tipFmt: n0});
  dsC.push({label: 'Presupuesto', data: cus.map(r => r.a.ppto), backgroundColor: hi.map(a => alpha(C.ppto, a * .85)), borderRadius: 3, tipFmt: n0});
  mkChart('cPcu', {type: 'bar', data: {labels: cus.map(r => r.cu), datasets: dsC},
    options: baseOpts({datasets: {bar: {categoryPercentage: .74, barPercentage: .92}},
      onClick: (e, els) => { if (els.length) { const c = cus[els[0].index].cu; S.cu = S.cu === c ? ALL_CU : c; render(); } },
      onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; },
      scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}, autoSkip: false, maxRotation: 40}},
               y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => n0(v)}}}})});

  const dim = dimOf();
  const dsM = [{type: 'line', label: 'Presupuesto', data: ms.map(m => raw('per', S.anio, m).ppto), borderColor: C.ppto, backgroundColor: C.ppto, borderWidth: 2.5, pointRadius: 3, order: 0, tipFmt: n0, pill: {bg: C.ppto, pos: 'point', dy: -14, fmt: n0}},
    {label: `Real ${S.anio}`, data: ms.map(m => raw('per', S.anio, m).real), backgroundColor: ms.map((m, i) => alpha(C.real, dim.includes(i) ? .45 : 1)), borderRadius: 3, order: 1, _dimIdx: dim, tipFmt: n0, pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: n0, pos: 'inside'}}];
  if (hasLY()) dsM.push({label: `${S.anio - 1}`, data: ms.map(m => raw('per', S.anio - 1, m).real), backgroundColor: ms.map((m, i) => alpha(C.ly, dim.includes(i) ? .45 : 1)), borderRadius: 3, order: 2, tipFmt: n0, _dimIdx: dim, pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: n0, pos: 'inside', fgIn: '#10275e'}});
  mkChart('cPm', {type: 'bar', data: {labels: ms.map(lab), datasets: dsM},
    options: baseOpts({datasets: {bar: {categoryPercentage: .7, barPercentage: .92}}, scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}}, y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => n0(v)}}}})});
}

function personalTable() {
  const row = cu => {
    const a = valP('per', S.anio, cu), l = hasLY() ? valP('per', S.anio - 1, cu).real : null, cm = costoMensual(S.anio, cu);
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

/* ================= PÁGINA: COMPARATIVO ENTRE AÑOS ================= */
const cmpYears = () => { const a = D.meta.anios.slice().sort(); return a.slice(-2); };
const METRICAS = {
  ing: {t: 'Ingresos', good: 1, f: (y, cu, cat) => valP('ing', y, cu, ALL_CAT).real},
  cos: {t: 'Costos de personal', good: -1, f: (y, cu, cat) => valP('cos', y, cu, cat).real},
  mar: {t: 'Ingresos − costos', good: 1, f: (y, cu, cat) => dif(valP('ing', y, cu, ALL_CAT).real, valP('cos', y, cu, cat).real)},
  part: {t: 'Costos / ingresos', good: -1, pct: 1, f: (y, cu, cat) => { const i = valP('ing', y, cu, ALL_CAT).real, c = valP('cos', y, cu, cat).real; return i && c != null ? c / i : null; }},
  per: {t: 'Personal', good: 0, cnt: 1, f: (y, cu) => valP('per', y, cu).real}
};
function mSerie(key, y, m, cu = S.cu, cat = S.cat) {
  const s = k => serie(k, y, m, cu, k === 'cos' ? cat : ALL_CAT).real;
  if (key === 'ing') return s('ing');
  if (key === 'cos') return s('cos');
  if (key === 'mar') return dif(s('ing'), s('cos'));
  if (key === 'part') { const i = s('ing'), c = s('cos'); return i && c != null ? c / i : null; }
  return raw('per', y, m, cu).real;
}
function pComparativo() {
  const [y1, y2] = cmpYears(), ms = D.meta.meses, key = S.cmpMet, M = METRICAS[key];
  if (!y1 || y1 === y2) { $('#view').innerHTML = '<div class="note">La base tiene un solo año; no hay comparativo disponible.</div>'; return; }
  const fmtV = (k, v) => METRICAS[k].pct ? pct(v) : METRICAS[k].cnt ? n0(v) : `${mon(v)} M`;
  const varTxt = (k, a, b) => {
    if (a == null || b == null) return '<span class="neu">sin comparación</span>';
    const mt = METRICAS[k];
    if (mt.pct) { const pp = (b - a) * 100; const ok = mt.good * pp >= 0; return `<span class="${mt.good ? (ok ? 'up' : 'down') : 'neu'}">${pp >= 0 ? '▲ +' : '▼ '}${nf1.format(pp)} p.p.</span>`; }
    const dv = b - a, dp = a ? dv / Math.abs(a) : null, ok = mt.good * dv >= 0;
    return `<span class="${mt.good ? (ok ? 'up' : 'down') : 'neu'}">${dv >= 0 ? '▲' : '▼'} ${pct(dp, true)}</span> · ${dv >= 0 ? '+' : ''}${mt.cnt ? n0(dv) : mon(dv).replace('$-', '-$') + ' M'}`;
  };
  const noIng = S.cu === 'Staff Rectoría';
  const kpi = k => {
    const a = METRICAS[k].f(y1, S.cu, S.cat), b = METRICAS[k].f(y2, S.cu, S.cat);
    const na = noIng && k !== 'cos' && k !== 'per';
    return `<div class="kpi big cmpk ${k === key ? 'act' : ''}" data-met="${k}"><div class="t">${METRICAS[k].t}${k === 'per' && S.vista === 'suma' && selMeses().length > 1 ? ' (prom.)' : ''}</div>
      <div class="v">${na ? '—' : fmtV(k, b).replace(' M', '')}${!na && !METRICAS[k].pct && !METRICAS[k].cnt ? '<small>M</small>' : ''}</div>
      <div class="d">${y1}: <b>${na ? '—' : fmtV(k, a)}</b><br>${na ? 'No aplica' : varTxt(k, a, b)}</div></div>`;
  };

  $('#view').innerHTML = `${modeNote()}
  <div class="note info">Compara el <b>mismo periodo</b> en ${y1} y ${y2}: ${S.vista === 'acum' ? `acumulado del año hasta <b>${lastSel()}</b>` : `<b>${selMeses().join(' + ')}</b>`}. Use los meses de arriba para agrupar (p. ej. Abr + May) y haga clic en un indicador para verlo en los gráficos.</div>
  <div class="grid g5">${Object.keys(METRICAS).map(kpi).join('')}</div>

  <div class="grid g2" style="grid-template-columns:minmax(0,1.4fr) minmax(0,1fr)">
    <div class="card"><h2 class="c">${M.t} por mes · ${y1} vs ${y2} (${key === 'per' ? 'cantidad' : vistaTxt()})</h2>
      <div class="seg seg-sm" id="segMet">${Object.entries(METRICAS).map(([k, v]) => `<button data-met="${k}" class="${k === key ? 'on' : ''}">${v.t}</button>`).join('')}</div>
      <div class="legend"><span><i style="background:${C.ly}"></i>${y1}</span><span><i style="background:${C.real}"></i>${y2}</span><span><i style="background:${C.accent}"></i>Variación %${M.pct ? ' (p.p.)' : ''}</span></div>
      <div class="chart xl"><canvas id="cCmpM"></canvas></div></div>
    <div class="card"><h2 class="c">${M.t} por Centro Universitario · ${periodTxtCmp()}</h2>
      <div class="legend"><span><i style="background:${C.ly}"></i>${y1}</span><span><i style="background:${C.real}"></i>${y2}</span></div>
      <div class="chart xl"><canvas id="cCmpCu"></canvas></div></div>
  </div>

  <div class="card" style="margin-bottom:14px"><h2 class="c">Comparativo ${y1} vs ${y2} por Centro Universitario · ${periodTxtCmp()}</h2>
    <div class="tbl-wrap">${cmpCuTable(y1, y2)}</div>
    <p class="sub" style="margin:8px 0 0">Valores en millones de pesos; personal en número de personas${S.vista === 'suma' && selMeses().length > 1 ? ' (promedio de los meses)' : ''}. En costos, una variación negativa es favorable.</p></div>

  <div class="card"><h2 class="c">Costos de personal por categoría · ${y1} vs ${y2} · ${periodTxtCmp()}</h2>
    <div class="tbl-wrap">${cmpCatTable(y1, y2)}</div></div>`;

  document.querySelectorAll('[data-met]').forEach(b => b.onclick = () => { S.cmpMet = b.dataset.met; render(); });

  // Gráfico mensual y1 vs y2
  const dim = dimOf();
  const a1 = ms.map(m => mSerie(key, y1, m)), a2 = ms.map(m => mSerie(key, y2, m));
  const vr = ms.map((m, i) => a1[i] == null || a2[i] == null ? null : M.pct ? (a2[i] - a1[i]) : a1[i] ? a2[i] / Math.abs(a1[i]) - 1 : null);
  const fv = v => M.pct ? pct(v) : M.cnt ? n0(v) : compact(v);
  mkChart('cCmpM', {type: 'bar', data: {labels: ms.map(m => shortM(m)), datasets: [
      {type: 'line', label: M.pct ? 'Variación (p.p.)' : 'Variación %', data: vr, yAxisID: 'y1', borderColor: C.accent, backgroundColor: C.accent, borderWidth: 2.5, pointRadius: 3.5,
       order: 0, spanGaps: true, tipFmt: v => M.pct ? `${nf1.format(v * 100)} p.p.` : pct(v, true), pill: {bg: C.accent, pos: 'point', dy: -15, fmt: v => M.pct ? `${v >= 0 ? '+' : ''}${nf1.format(v * 100)} pp` : pct(v, true)}},
      {label: `${y1}`, data: a1, backgroundColor: ms.map((m, i) => alpha(C.ly, dim.includes(i) ? .45 : 1)), borderRadius: 3, order: 1, _dimIdx: dim, tipFmt: v => M.pct ? pct(v) : M.cnt ? n0(v) : mon(v) + ' M', pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside', fgIn: '#10275e', fmt: fv}},
      {label: `${y2}`, data: a2, backgroundColor: ms.map((m, i) => alpha(C.real, dim.includes(i) ? .45 : 1)), borderRadius: 3, order: 2, _dimIdx: dim, tipFmt: v => M.pct ? pct(v) : M.cnt ? n0(v) : mon(v) + ' M', pill: {bg: '#dbe8fb', fg: '#1c2b4d', pos: 'inside', fmt: fv}}]},
    options: baseOpts({datasets: {bar: {categoryPercentage: .7, barPercentage: .92}},
      scales: {x: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}},
        y: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => M.pct ? nf0.format(v * 100) + '%' : M.cnt ? n0(v) : compact(v)}},
        y1: {position: 'right', grid: {display: false}, border: {display: false}, suggestedMin: Math.min(0, ...vr.filter(v => v != null)) * 1.4 - .05, suggestedMax: Math.max(0, ...vr.filter(v => v != null)) * 2.2 + .05,
             ticks: {color: C.accent, callback: v => M.pct ? nf0.format(v * 100) + ' pp' : nf0.format(v * 100) + '%'}}}})});

  // Por CU
  const cus = D.meta.cus.filter(c => !(c === 'Staff Rectoría' && ['ing', 'mar', 'part'].includes(key)));
  const rows = cus.map(c => ({cu: c, a: M.f(y1, c, S.cat), b: M.f(y2, c, S.cat)})).sort((x, y) => (y.b || 0) - (x.b || 0));
  if (M.pct) {
    mkChart('cCmpCu', {type: 'bar', data: {labels: rows.map(r => r.cu), datasets: [
      {label: `${y1}`, data: rows.map(r => r.a), backgroundColor: C.ly, borderRadius: 3, tipFmt: v => pct(v)},
      {label: `${y2}`, data: rows.map(r => r.b), backgroundColor: C.real, borderRadius: 3, tipFmt: v => pct(v), pill: {bg: '#dbe8fb', fg: '#1c2b4d', fmt: v => pct(v)}}]},
      options: baseOpts({indexAxis: 'y', layout: {padding: {right: 54}}, datasets: {bar: {categoryPercentage: .74, barPercentage: .9}},
        scales: {x: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => nf0.format(v * 100) + '%'}}, y: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}}}})});
  } else {
    mkChart('cCmpCu', {type: 'bar', data: {labels: rows.map(r => r.cu), datasets: [
      {label: `${y1}`, data: rows.map(r => r.a), backgroundColor: rows.map(r => alpha(C.ly, S.cu === ALL_CU || r.cu === S.cu ? 1 : .35)), borderRadius: 3, tipFmt: v => M.cnt ? n0(v) : mon(v) + ' M'},
      {label: `${y2}`, data: rows.map(r => r.b), backgroundColor: rows.map(r => alpha(C.real, S.cu === ALL_CU || r.cu === S.cu ? 1 : .35)), borderRadius: 3, tipFmt: v => M.cnt ? n0(v) : mon(v) + ' M',
       pill: {bg: '#fdf1dc', fg: '#6b4510', fmt: v => { const r = rows.find(x => x.b === v); return r && r.a ? pct(r.b / Math.abs(r.a) - 1, true) : ''; }}}]},
      options: baseOpts({indexAxis: 'y', layout: {padding: {right: 64}}, datasets: {bar: {categoryPercentage: .74, barPercentage: .9}},
        onClick: (e, els) => { if (els.length) { const c = rows[els[0].index].cu; S.cu = S.cu === c ? ALL_CU : c; render(); } },
        onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; },
        scales: {x: {grid: {color: C.grid}, border: {display: false}, ticks: {color: C.txt, callback: v => M.cnt ? n0(v) : compact(v)}}, y: {grid: {display: false}, ticks: {color: C.txt, font: {weight: 600}}}}})});
  }
}
const periodTxtCmp = () => S.vista === 'acum' ? `acumulado a ${shortM(lastSel()).toLowerCase()}` : mesesTxt();
function cmpCuTable(y1, y2) {
  const cell = (a, b, good, cnt) => {
    const dv = dif(b, a), dp = a ? dv / Math.abs(a) : null;
    const c = dv == null || !good ? '' : good * dv >= 0 ? 'up' : 'down';
    return `<td>${cnt ? n0(a) : n0(a)}</td><td>${n0(b)}</td><td class="${c}">${pct(dp, true)}</td>`;
  };
  const row = cu => {
    const i1 = valP('ing', y1, cu, ALL_CAT).real, i2 = valP('ing', y2, cu, ALL_CAT).real;
    const c1 = valP('cos', y1, cu, S.cat).real, c2 = valP('cos', y2, cu, S.cat).real;
    const p1 = valP('per', y1, cu).real, p2 = valP('per', y2, cu).real;
    const r1 = i1 && c1 != null ? c1 / i1 : null, r2 = i2 && c2 != null ? c2 / i2 : null;
    return {cu, i1, i2, c1, c2, p1, p2, r1, r2};
  };
  const rows = D.meta.cus.map(row), T = row(ALL_CU);
  const tr = (r, cls, name) => `<tr class="${cls}"><td>${name}</td>
    ${r.cu === 'Staff Rectoría' ? '<td>n/a</td><td>n/a</td><td>—</td>' : cell(r.i1, r.i2, 1)}
    ${cell(r.c1, r.c2, -1)}
    <td>${pct(r.r1)}</td><td>${pct(r.r2)}</td><td class="${r.r1 == null || r.r2 == null ? '' : r.r2 <= r.r1 ? 'up' : 'down'}">${r.r1 == null || r.r2 == null ? '—' : (r.r2 >= r.r1 ? '+' : '') + nf1.format((r.r2 - r.r1) * 100) + ' p.p.'}</td>
    ${cell(r.p1, r.p2, 0, 1)}</tr>`;
  return `<table class="t"><thead>
    <tr><th rowspan="2" style="vertical-align:bottom">Centro Universitario</th><th colspan="3" class="grp">Ingresos</th><th colspan="3" class="grp">Costos de personal</th><th colspan="3" class="grp">Costos / ingresos</th><th colspan="3" class="grp">Personal</th></tr>
    <tr>${['', '', '', ''].map(() => `<th>${y1}</th><th>${y2}</th><th>Var</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => tr(r, r.cu === S.cu ? 'sel' : '', r.cu)).join('')}${tr(T, 'tot', 'Total sede')}</tbody></table>`;
}
function cmpCatTable(y1, y2) {
  const rows = D.meta.categorias.map(c => ({cat: c, a: valP('cos', y1, S.cu, c), b: valP('cos', y2, S.cu, c)}));
  const A = valP('cos', y1, S.cu, ALL_CAT), B = valP('cos', y2, S.cu, ALL_CAT);
  const tr = (n, a, b, cls) => {
    const dv = dif(b.real, a.real), dp = a.real ? dv / a.real : null;
    return `<tr class="${cls}"><td>${n}</td><td>${n0(a.real)}</td><td>${n0(b.real)}</td><td class="${dv == null || cls ? '' : dv <= 0 ? 'up' : 'down'}">${parenN(dv)}</td><td class="${dp == null || cls ? '' : dp <= 0 ? 'up' : 'down'}">${pct(dp, true)}</td>
      <td>${pct(a.ppto && a.real != null ? a.real / a.ppto : null)}</td><td>${pct(b.ppto && b.real != null ? b.real / b.ppto : null)}</td>
      <td>${pct(B.real && b.real != null ? b.real / B.real : null)}</td></tr>`;
  };
  return `<table class="t"><thead><tr><th>Categoría</th><th>Real ${y1}</th><th>Real ${y2}</th><th>$ Var</th><th>% Var</th><th>% Ejec. ${y1}</th><th>% Ejec. ${y2}</th><th>Part. ${y2}</th></tr></thead>
  <tbody>${rows.map(r => tr(r.cat, r.a, r.b, r.cat === S.cat ? 'sel' : '')).join('')}${tr('Total', A, B, 'tot')}</tbody></table>`;
}

/* ================= PÁGINA: DETALLE ================= */
let sortK = null, sortDir = -1, lastDetail = [];
function pDetalle() {
  const acum = S.vista === 'acum', months = acum ? [lastSel()] : selMeses();
  const v = (kind, anio, m, cu, cat) => acum ? cval(kind, anio, m, cu, cat) : mval(kind, anio, m, cu, cat);
  let rows = [];
  months.forEach(m => {
    const cus = S.cu === ALL_CU ? D.meta.cus : [S.cu];
    cus.forEach(cu => {
      if (S.cat === ALL_CAT && cu !== 'Staff Rectoría') {
        const a = v('ing', S.anio, m, cu), l = hasLY() ? v('ing', S.anio - 1, m, cu).real : null;
        rows.push({mes: m, cu, tipo: 'Ingresos', concepto: 'Ingresos operacionales', ...a, ly: l});
      }
      (S.cat === ALL_CAT ? D.meta.categorias : [S.cat]).forEach(cat => {
        const a = v('cos', S.anio, m, cu, cat), l = hasLY() ? v('cos', S.anio - 1, m, cu, cat).real : null;
        rows.push({mes: m, cu, tipo: 'Costos de personal', concepto: cat, ...a, ly: l});
      });
      if (S.cat === ALL_CAT) {
        const a = raw('per', S.anio, m, cu), l = hasLY() ? raw('per', S.anio - 1, m, cu).real : null;
        rows.push({mes: m, cu, tipo: 'Personal', concepto: 'Cantidad de personas', ...a, ly: l});
      }
    });
  });
  rows = rows.filter(r => r.real != null || r.ppto != null || r.ly != null);
  rows.forEach(r => { r.var = dif(r.real, r.ppto); r.ejec = r.ppto && r.real != null ? r.real / r.ppto : null; r.vly = r.ly && r.real != null ? r.real / r.ly - 1 : null; });
  if (S.q) { const q = norm(S.q); rows = rows.filter(r => norm(`${r.mes} ${r.cu} ${r.tipo} ${r.concepto}`).includes(q)); }
  const tOrd = {'Ingresos': 0, 'Costos de personal': 1, 'Personal': 2}, ms = D.meta.meses;
  if (sortK) rows.sort((a, b) => { const x = a[sortK], y = b[sortK];
    return (typeof x === 'string' ? x.localeCompare(y) : (x ?? -Infinity) - (y ?? -Infinity)) * sortDir; });
  else rows.sort((a, b) => ms.indexOf(a.mes) - ms.indexOf(b.mes) || tOrd[a.tipo] - tOrd[b.tipo] || D.meta.cus.indexOf(a.cu) - D.meta.cus.indexOf(b.cu) || a.concepto.localeCompare(b.concepto));
  lastDetail = rows;
  const tR = sum(rows.filter(r => r.tipo === 'Ingresos'), 'real'), tC = sum(rows.filter(r => r.tipo === 'Costos de personal'), 'real');
  const ly = hasLY() ? S.anio - 1 : null;
  const cols = [['mes', 'Mes'], ['cu', 'Centro Universitario'], ['tipo', 'Tipo'], ['concepto', 'Concepto'], ['real', `Real ${S.anio}`], ['ppto', 'Presupuesto'], ['var', 'Var vs ppto'], ['ejec', '% Ejec.'],
    ...(ly ? [['ly', `Real ${ly}`], ['vly', `Var vs ${ly}`]] : [])];
  const fv = (r, v) => v == null ? '—' : r.tipo === 'Personal' ? n0(v) : nf1.format(v);
  $('#view').innerHTML = `${modeNote()}<div class="card">
    <div class="det-bar"><div class="info"><b>${rows.length}</b> registros · ${periodLabel()} (${acum ? 'acumulado' : 'valor mensual'})${S.q ? ` · búsqueda: “${esc(S.q)}”` : ''} · Ingresos: <b>${mon(tR)} M</b> · Costos de personal: <b>${mon(tC)} M</b></div>
      <button class="btn" id="btnCsv">⬇ Descargar CSV</button></div>
    <div class="tbl-wrap tbl-detail"><table class="t"><thead><tr>${cols.map(([k, l]) => `<th class="sort" data-k="${k}"${['cu', 'tipo', 'concepto'].includes(k) ? ' style="text-align:left"' : ''}>${l}${sortK === k ? (sortDir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
    <tbody>${rows.length ? rows.map(r => {
      const goodV = x => r.tipo === 'Ingresos' ? x >= 0 : x <= 0;
      return `<tr><td>${r.mes} ${S.anio}</td><td style="text-align:left">${r.cu}</td><td style="text-align:left">${r.tipo}</td><td style="text-align:left">${esc(r.concepto)}</td>
      <td>${fv(r, r.real)}</td><td>${fv(r, r.ppto)}</td>
      <td class="${r.var == null || r.tipo === 'Personal' ? '' : goodV(r.var) ? 'up' : 'down'}">${fv(r, r.var)}</td><td>${pct(r.ejec)}</td>
      ${ly ? `<td>${fv(r, r.ly)}</td><td class="${r.vly == null || r.tipo === 'Personal' ? '' : goodV(r.vly) ? 'up' : 'down'}">${pct(r.vly, true)}</td>` : ''}</tr>`;
    }).join('') : `<tr><td colspan="${cols.length}" style="text-align:center;padding:24px;color:#6b7a93">Sin registros para los filtros seleccionados.</td></tr>`}</tbody></table></div>
    <p class="sub" style="margin:10px 0 0">Ingresos y costos en millones de pesos; personal en número de personas. Ingresos por CU según la hoja “INGRESOS X SEDE”, pendiente de validación de encabezados según el diccionario de la base.</p></div>`;
  document.querySelectorAll('th.sort').forEach(th => th.onclick = () => { const k = th.dataset.k; sortDir = sortK === k ? -sortDir : (['real', 'ppto', 'var', 'ejec', 'ly', 'vly'].includes(k) ? -1 : 1); sortK = k; render(); });
  $('#btnCsv').onclick = downloadCsv;
}
const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function downloadCsv() {
  const ly = hasLY() ? S.anio - 1 : null;
  const h = ['Mes', 'Año', 'Centro Universitario', 'Tipo', 'Concepto', 'Real', 'Presupuesto', 'Variación vs presupuesto', '% Ejecución', ...(ly ? [`Real ${ly}`, `% Var vs ${ly}`] : []), 'Vista'];
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const num = v => v == null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ',');
  const lines = [h.map(q).join(';'), ...lastDetail.map(r => [q(r.mes), S.anio, q(r.cu), q(r.tipo), q(r.concepto), num(r.real), num(r.ppto), num(r.var),
    r.ejec == null ? '' : num(r.ejec * 100), ...(ly ? [num(r.ly), r.vly == null ? '' : num(r.vly * 100)] : []), q(VISTA_TXT[S.vista])].join(';'))];
  const blob = new Blob(['﻿' + lines.join('\n')], {type: 'text/csv;charset=utf-8'});
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `detalle_financiero_STH_${S.anio}.csv`; a.click();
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
