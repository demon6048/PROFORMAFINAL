import { cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import { getProformaExactTotal } from '../canvas/proformaEngine.js';
import { loadProforma } from './historyModal.js';

const MONTHS_SHORT = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTHS_FULL = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];
const WEEKDAYS_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const escAttr = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// Clasificación automática por línea de negocio
const BUSINESS_LINES = [
  {
    key: 'cctv',
    label: 'Cámaras & CCTV',
    color: '#06b6d4',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-400/35',
    keywords: [
      'CAMARA', 'CÁMARA', 'EZVIZ', 'HIKVISION', 'DAHUA', 'DVR', 'NVR', 'CCTV',
      'BALUN', 'VIDEOVIGILANCIA', 'PURPLE', 'PURPURA', 'C6N', 'H8C', 'C3N',
      'H6C', 'C8C', 'DOMO', 'TUBO', 'BULLET', 'PTZ', 'FUENTE 12V', 'VIGILANCIA'
    ]
  },
  {
    key: 'computo',
    label: 'Cómputo & Laptops',
    color: '#3b82f6',
    badgeClass: 'bg-blue-500/15 text-blue-300 border-blue-400/35',
    keywords: [
      'PC', 'LAPTOP', 'CPU', 'MONITOR', 'TECLADO', 'MOUSE', 'RAM', 'DDR', 'SSD',
      'NVME', 'M.2', 'DISCO', 'CORE I', 'INTEL', 'RYZEN', 'AMD', 'PLACA',
      'MAINBOARD', 'MOTHERBOARD', 'CASE', 'GAMER', 'COMPUTADORA', 'RTX', 'GTX',
      'TARJETA DE VIDEO', 'FUENTE DE PODER', 'ESTABILIZADOR', 'UPS', 'ALL IN ONE'
    ]
  },
  {
    key: 'impresoras',
    label: 'Impresoras & Tintas',
    color: '#a855f7',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-400/35',
    keywords: [
      'IMPRESORA', 'EPSON', 'ECOTANK', 'HP', 'CANON', 'BROTHER', 'XEROX',
      'TINTA', 'TONER', 'TÓNER', 'CABEZAL', 'TAMBOR', 'DRUM', 'FOTOCOPIADORA',
      'RODILLO', 'MULTIFUNCIONAL', 'L3250', 'L3210', 'L5190', 'L555', 'NEVERSTOP',
      'CARTUCHO', 'ALMOHADILLA'
    ]
  },
  {
    key: 'redes',
    label: 'Redes & Fibra',
    color: '#10b981',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    keywords: [
      'ROUTER', 'SWITCH', 'MIKROTIK', 'UBIQUITI', 'TP-LINK', 'TPLINK', 'UTP',
      'CAT6', 'CAT5', 'FIBRA', 'PATCH', 'RACK', 'ACCESS POINT', 'WIFI', 'WI-FI',
      'ANTENA', 'RJ45', 'CANALETA', 'TUBERIA', 'TUBERÍA', 'RED', 'CABLEADO',
      'CISCO', 'HPE', 'TRANSCEIVER', 'MEDIA CONVERTER', 'PON'
    ]
  },
  {
    key: 'soporte',
    label: 'Soporte, Soft & Otros',
    color: '#f59e0b',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
    keywords: []
  }
];

const dashState = {
  preset: 'month',
  year: String(new Date().getFullYear()),
  month: String(new Date().getMonth()),
  dateFrom: '',
  dateTo: '',
  statusFilter: 'Terminado',
  search: '',
  activeLevelTab: 'all',
  lastFilteredRecords: []
};

let dashResizeBound = false;

const parseLocalDate = (dateStr) => {
  const parts = String(dateStr || '').split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null;
  return new Date(y, m, d);
};

const toYMD = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getRecordTimeInfo = (prof) => {
  let hours = null;
  let minutes = null;

  if (prof.saleTime && /^\d{1,2}:\d{2}/.test(String(prof.saleTime))) {
    const [h, m] = String(prof.saleTime).split(':');
    hours = parseInt(h, 10);
    minutes = parseInt(m, 10);
  } else {
    const iso = prof.createdAt || prof.updatedAt;
    if (iso) {
      const dt = new Date(iso);
      if (!Number.isNaN(dt.getTime())) {
        hours = dt.getHours();
        minutes = dt.getMinutes();
      }
    }
  }

  if (hours === null || minutes === null || Number.isNaN(hours)) {
    return { hour24: null, label: '--:--' };
  }

  const ampm = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  const label = `${String(h12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${ampm}`;
  return { hour24: hours, label };
};

const classifyTextCategory = (text) => {
  const upper = String(text || '').toUpperCase();
  for (const cat of BUSINESS_LINES) {
    if (cat.keywords.length > 0 && cat.keywords.some((kw) => upper.includes(kw))) {
      return cat;
    }
  }
  return BUSINESS_LINES[BUSINESS_LINES.length - 1];
};

const getProformaMainCategory = (prof) => {
  const scores = {};
  const items = Array.isArray(prof.items) ? prof.items : [];
  if (items.length > 0) {
    items.forEach((it) => {
      const cat = classifyTextCategory(it.desc);
      const val = Math.max(1, (parseFloat(it.qty) || 1) * (parseFloat(it.price) || 1));
      scores[cat.key] = (scores[cat.key] || 0) + val;
    });
  } else if (prof.generalDesc) {
    const cat = classifyTextCategory(prof.generalDesc);
    scores[cat.key] = 1;
  }

  let bestKey = 'soporte';
  let bestVal = -1;
  Object.entries(scores).forEach(([k, v]) => {
    if (v > bestVal) {
      bestVal = v;
      bestKey = k;
    }
  });
  return BUSINESS_LINES.find((c) => c.key === bestKey) || BUSINESS_LINES[BUSINESS_LINES.length - 1];
};

const getExactCost = (prof) => {
  if (prof.manualCost && String(prof.manualCost).trim() !== '' && parseFloat(prof.manualCost) > 0) {
    return parseFloat(prof.manualCost);
  }
  if (prof.cost && parseFloat(prof.cost) > 0) return parseFloat(prof.cost);
  if (Array.isArray(prof.items)) {
    return prof.items.reduce(
      (acc, it) => acc + (parseFloat(it.qty) || 0) * (parseFloat(it.cost) || 0),
      0
    );
  }
  return 0;
};

const computeBusinessTier = (totalSales) => {
  const tiers = [
    { name: 'NIVEL 1 • ARRANQUE', min: 0, next: 3000 },
    { name: 'NIVEL 2 • BRONCE TECH', min: 3000, next: 10000 },
    { name: 'NIVEL 3 • PLATA PRO', min: 10000, next: 25000 },
    { name: 'NIVEL 4 • ORO MASTER', min: 25000, next: 60000 },
    { name: 'NIVEL 5 • DIAMANTE', min: 60000, next: 120000 }
  ];
  let current = tiers[0];
  for (const t of tiers) {
    if (totalSales >= t.min) current = t;
  }
  const span = Math.max(1, current.next - current.min);
  const pct = Math.min(100, Math.max(6, Math.round(((totalSales - current.min) / span) * 100)));
  return { name: current.name, pct };
};

const populateYearSelector = () => {
  const yearSel = document.getElementById('dashYearSelect');
  if (!yearSel) return;
  const yearsSet = new Set([new Date().getFullYear()]);
  state.proformasList.forEach((p) => {
    const dt = parseLocalDate(p.date);
    if (dt) yearsSet.add(dt.getFullYear());
  });
  const sortedYears = Array.from(yearsSet).sort((a, b) => b - a);
  yearSel.innerHTML = '<option value="all">Año: Todos</option>';
  sortedYears.forEach((y) => {
    const opt = document.createElement('option');
    opt.value = String(y);
    opt.textContent = `Año: ${y}`;
    yearSel.appendChild(opt);
  });
  yearSel.value = dashState.year;
};

const syncFilterInputsUI = () => {
  const yearSel = document.getElementById('dashYearSelect');
  const monthSel = document.getElementById('dashMonthSelect');
  const fromEl = document.getElementById('dashDateFrom');
  const toEl = document.getElementById('dashDateTo');
  const statusEl = document.getElementById('dashStatusFilter');
  const searchEl = document.getElementById('dashSearchInput');

  if (yearSel) yearSel.value = dashState.year;
  if (monthSel) monthSel.value = dashState.month;
  if (fromEl) fromEl.value = dashState.dateFrom;
  if (toEl) toEl.value = dashState.dateTo;
  if (statusEl) statusEl.value = dashState.statusFilter;
  if (searchEl) searchEl.value = dashState.search;

  document.querySelectorAll('.dash-preset-btn').forEach((btn) => {
    btn.className =
      'dash-preset-btn px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-700 bg-slate-900 text-slate-300 hover:border-cyan-400/50 transition-all';
  });
  const activePresetBtn = document.getElementById(`dashPreset_${dashState.preset}`);
  if (activePresetBtn) {
    activePresetBtn.className =
      'dash-preset-btn px-3 py-1.5 rounded-lg text-xs font-bold border border-cyan-400/60 bg-cyan-500/20 text-cyan-200 shadow-[0_0_12px_rgba(6,182,212,0.2)] transition-all';
  }
};

const matchesDateFilter = (prof) => {
  const dt = parseLocalDate(prof.date);
  if (!dt) return dashState.preset === 'all';

  if (dashState.preset === 'all') return true;

  if (dashState.dateFrom || dashState.dateTo) {
    const dStr = prof.date || '';
    if (dashState.dateFrom && dStr < dashState.dateFrom) return false;
    if (dashState.dateTo && dStr > dashState.dateTo) return false;
    return true;
  }

  if (dashState.year !== 'all' && dt.getFullYear() !== parseInt(dashState.year, 10)) return false;
  if (dashState.month !== 'all' && dt.getMonth() !== parseInt(dashState.month, 10)) return false;
  return true;
};

const matchesStatusFilter = (prof) => {
  const st = prof.status || 'Solo Proforma';
  if (dashState.statusFilter === 'Terminado') return st === 'Terminado';
  if (dashState.statusFilter === 'Confirmed') return st === 'Terminado' || st === 'Aprobado';
  return true;
};

const getActivePeriodLabel = () => {
  if (dashState.preset === 'today') return `Hoy • ${dashState.dateFrom.split('-').reverse().join('/')}`;
  if (dashState.preset === 'all') return 'Todo el Historial';
  if (dashState.dateFrom && dashState.dateTo) {
    const f1 = dashState.dateFrom.split('-').reverse().join('/');
    const f2 = dashState.dateTo.split('-').reverse().join('/');
    return f1 === f2 ? `Día: ${f1}` : `Rango: ${f1} al ${f2}`;
  }
  if (dashState.dateFrom) return `Desde ${dashState.dateFrom.split('-').reverse().join('/')}`;
  if (dashState.dateTo) return `Hasta ${dashState.dateTo.split('-').reverse().join('/')}`;
  if (dashState.year !== 'all' && dashState.month !== 'all') {
    return `${MONTHS_FULL[parseInt(dashState.month, 10)] || ''} ${dashState.year}`;
  }
  if (dashState.year !== 'all') return `Año ${dashState.year}`;
  if (dashState.month !== 'all') return `Mes: ${MONTHS_FULL[parseInt(dashState.month, 10)] || ''}`;
  return 'Filtro Personalizado';
};

// GRÁFICO 1: EVOLUCIÓN VENTAS VS GANANCIA NETA (NEÓN)
const drawTimelineChart = (records) => {
  const canvas = document.getElementById('dashTimelineCanvas');
  if (!canvas) return;
  const parent = canvas.parentElement;
  const cssW = Math.max(300, parent ? parent.clientWidth : 600);
  const cssH = Math.max(220, parent ? parent.clientHeight : 260);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);

  const sym = state.companyConfig?.currencySymbol || 'S/';
  const titleEl = document.getElementById('dashTimelineTitle');
  const subEl = document.getElementById('dashTimelineSubtitle');

  let groupMode = 'month';
  if (dashState.preset === 'today' || (dashState.dateFrom && dashState.dateFrom === dashState.dateTo)) {
    groupMode = 'hour';
  } else if (dashState.month !== 'all' || (dashState.dateFrom && dashState.dateTo)) {
    const d1 = parseLocalDate(dashState.dateFrom);
    const d2 = parseLocalDate(dashState.dateTo);
    const diffDays = d1 && d2 ? Math.abs((d2 - d1) / 86400000) : 31;
    groupMode = diffDays <= 45 ? 'day' : 'month';
  }

  const buckets = [];
  if (groupMode === 'hour') {
    if (titleEl) titleEl.innerText = 'Actividad de Ventas por Hora del Día';
    if (subEl) subEl.innerText = 'Distribución horaria de ventas y ganancia neta';
    const slots = [
      { key: '08', label: '08-10h', from: 0, to: 10 },
      { key: '10', label: '10-12h', from: 10, to: 12 },
      { key: '12', label: '12-14h', from: 12, to: 14 },
      { key: '14', label: '14-16h', from: 14, to: 16 },
      { key: '16', label: '16-18h', from: 16, to: 18 },
      { key: '18', label: '18-20h', from: 18, to: 20 },
      { key: '20', label: '20-24h', from: 20, to: 24 }
    ];
    slots.forEach((s) => buckets.push({ ...s, sales: 0, profit: 0 }));
    records.forEach((r) => {
      const h = r.timeInfo.hour24 !== null ? r.timeInfo.hour24 : 12;
      const slot = buckets.find((b) => h >= b.from && h < b.to) || buckets[buckets.length - 1];
      slot.sales += r.total;
      slot.profit += r.profit;
    });
  } else if (groupMode === 'day') {
    if (titleEl) titleEl.innerText = 'Evolución Diaria — Ventas vs Ganancia';
    if (subEl) subEl.innerText = 'Rendimiento por día dentro del periodo seleccionado';
    const dayMap = new Map();
    records.forEach((r) => {
      const dt = parseLocalDate(r.prof.date);
      if (!dt) return;
      const key = r.prof.date;
      if (!dayMap.has(key)) {
        dayMap.set(key, {
          key,
          label: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
          sales: 0,
          profit: 0
        });
      }
      const entry = dayMap.get(key);
      entry.sales += r.total;
      entry.profit += r.profit;
    });
    Array.from(dayMap.values())
      .sort((a, b) => a.key.localeCompare(b.key))
      .slice(-16)
      .forEach((b) => buckets.push(b));
  } else {
    if (titleEl) titleEl.innerText = 'Evolución Mensual — Ventas vs Ganancia';
    if (subEl) subEl.innerText = 'Comparativa mes a mes de ingresos y utilidad neta';
    for (let m = 0; m < 12; m++) {
      buckets.push({ key: m, label: MONTHS_SHORT[m], sales: 0, profit: 0 });
    }
    records.forEach((r) => {
      const dt = parseLocalDate(r.prof.date);
      if (!dt) return;
      const m = dt.getMonth();
      buckets[m].sales += r.total;
      buckets[m].profit += r.profit;
    });
  }

  const maxVal = Math.max(10, ...buckets.map((b) => Math.max(b.sales, b.profit)));

  if (records.length === 0 || buckets.length === 0) {
    ctx.fillStyle = '#64748b';
    ctx.font = '700 12px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Sin ventas registradas para este periodo', cssW / 2, cssH / 2);
    return;
  }

  const padL = 56;
  const padR = 16;
  const padT = 22;
  const padB = 34;
  const plotW = cssW - padL - padR;
  const plotH = cssH - padT - padB;

  const gridSteps = 4;
  ctx.font = '600 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let i = 0; i <= gridSteps; i++) {
    const frac = i / gridSteps;
    const y = padT + plotH - frac * plotH;
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(cssW - padR, y);
    ctx.stroke();

    const val = maxVal * frac;
    const labelVal = val >= 1000 ? `${(val / 1000).toFixed(1)}k` : `${Math.round(val)}`;
    ctx.fillStyle = '#64748b';
    ctx.fillText(`${sym}${labelVal}`, padL - 8, y);
  }

  const slotW = plotW / buckets.length;
  const barW = Math.min(34, Math.max(10, slotW * 0.52));
  const profitPoints = [];

  buckets.forEach((b, idx) => {
    const centerX = padL + slotW * idx + slotW / 2;
    const salesH = (b.sales / maxVal) * plotH;
    const profitH = (Math.max(0, b.profit) / maxVal) * plotH;

    if (salesH > 0) {
      const bx = centerX - barW / 2;
      const by = padT + plotH - salesH;
      const grad = ctx.createLinearGradient(bx, by, bx, padT + plotH);
      grad.addColorStop(0, '#22d3ee');
      grad.addColorStop(0.5, '#3b82f6');
      grad.addColorStop(1, 'rgba(30, 58, 138, 0.45)');

      ctx.save();
      ctx.shadowColor = 'rgba(6, 182, 212, 0.35)';
      ctx.shadowBlur = 10;
      ctx.fillStyle = grad;
      const r = Math.min(5, barW / 2, salesH);
      ctx.beginPath();
      ctx.moveTo(bx, padT + plotH);
      ctx.lineTo(bx, by + r);
      ctx.quadraticCurveTo(bx, by, bx + r, by);
      ctx.lineTo(bx + barW - r, by);
      ctx.quadraticCurveTo(bx + barW, by, bx + barW, by + r);
      ctx.lineTo(bx + barW, padT + plotH);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      if (b.sales > 0 && buckets.length <= 12) {
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '700 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        const txt = b.sales >= 1000 ? `${(b.sales / 1000).toFixed(1)}k` : `${Math.round(b.sales)}`;
        ctx.fillText(txt, centerX, by - 4);
      }
    }

    profitPoints.push({ x: centerX, y: padT + plotH - profitH, val: b.profit });

    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 10px "Exo 2", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(b.label, centerX, padT + plotH + 10);
  });

  if (profitPoints.length > 1) {
    ctx.save();
    ctx.shadowColor = 'rgba(16, 185, 129, 0.7)';
    ctx.shadowBlur = 10;
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    profitPoints.forEach((pt, idx) => {
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.restore();
  }

  profitPoints.forEach((pt) => {
    if (pt.val <= 0) return;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fillStyle = '#050a18';
    ctx.fill();
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  });
};

// GRÁFICO 2: DONUT POR LÍNEA DE NEGOCIO
const drawCategoryDonut = (records) => {
  const canvas = document.getElementById('dashCategoryCanvas');
  const legendEl = document.getElementById('dashCategoryLegend');
  if (!canvas || !legendEl) return;

  const sym = state.companyConfig?.currencySymbol || 'S/';
  const totalsByCat = {};
  BUSINESS_LINES.forEach((c) => {
    totalsByCat[c.key] = { ...c, sales: 0, profit: 0, count: 0 };
  });

  records.forEach((r) => {
    const items = Array.isArray(r.prof.items) ? r.prof.items : [];
    const itemsSum = items.reduce((s, it) => s + (parseFloat(it.qty) || 0) * (parseFloat(it.price) || 0), 0);

    if (items.length > 0 && itemsSum > 0) {
      const scaleFactor = r.total / itemsSum;
      items.forEach((it) => {
        const cat = classifyTextCategory(it.desc);
        const qty = parseFloat(it.qty) || 1;
        const itemSale = qty * (parseFloat(it.price) || 0) * scaleFactor;
        const itemCost = qty * (parseFloat(it.cost) || 0);
        totalsByCat[cat.key].sales += itemSale;
        totalsByCat[cat.key].profit += Math.max(0, itemSale - itemCost);
        totalsByCat[cat.key].count += qty;
      });
    } else {
      const mainCat = r.category;
      totalsByCat[mainCat.key].sales += r.total;
      totalsByCat[mainCat.key].profit += r.profit;
      totalsByCat[mainCat.key].count += 1;
    }
  });

  const sortedCats = Object.values(totalsByCat).sort((a, b) => b.sales - a.sales);
  const grandTotal = sortedCats.reduce((s, c) => s + c.sales, 0);

  const parent = canvas.parentElement;
  const size = Math.min(200, Math.max(150, parent ? Math.min(parent.clientWidth, parent.clientHeight) : 180));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(size * dpr);
  canvas.height = Math.round(size * dpr);
  canvas.style.width = `${size}px`;
  canvas.style.height = `${size}px`;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, size, size);

  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.39;
  const thickness = size * 0.13;

  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(51, 65, 85, 0.45)';
  ctx.lineWidth = thickness;
  ctx.stroke();

  if (grandTotal > 0) {
    let startAngle = -Math.PI / 2;
    sortedCats.forEach((cat) => {
      if (cat.sales <= 0) return;
      const slice = (cat.sales / grandTotal) * Math.PI * 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, startAngle, startAngle + slice - 0.03);
      ctx.strokeStyle = cat.color;
      ctx.lineWidth = thickness;
      ctx.lineCap = 'butt';
      ctx.shadowColor = cat.color;
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.restore();
      startAngle += slice;
    });
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 9px "Orbitron", sans-serif';
  ctx.fillText('RUBROS', cx, cy - 10);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 13px "JetBrains Mono", monospace';
  const topCat = sortedCats[0];
  const topPct = grandTotal > 0 && topCat ? Math.round((topCat.sales / grandTotal) * 100) : 0;
  ctx.fillText(grandTotal > 0 ? `${topPct}%` : '0%', cx, cy + 9);

  legendEl.innerHTML = sortedCats
    .map((cat) => {
      const pct = grandTotal > 0 ? (cat.sales / grandTotal) * 100 : 0;
      return `
        <div class="space-y-1">
          <div class="flex items-center justify-between text-[11px]">
            <span class="flex items-center gap-2 font-bold text-slate-200 truncate">
              <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${cat.color}; box-shadow: 0 0 8px ${cat.color}"></span>
              ${cat.label}
            </span>
            <span class="font-mono font-bold text-slate-300 shrink-0 ml-2">
              ${sym} ${cat.sales.toFixed(0)} <span class="text-slate-500">(${pct.toFixed(0)}%)</span>
            </span>
          </div>
          <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
            <div class="h-full rounded-full transition-all duration-500" style="width:${pct.toFixed(1)}%; background:${cat.color}"></div>
          </div>
        </div>
      `;
    })
    .join('');
};

// NIVEL 3: TOP PRODUCTOS, TOP CLIENTES Y TABLA CRONOLÓGICA
const renderLevel3Details = (records) => {
  const sym = state.companyConfig?.currencySymbol || 'S/';
  const prefix = state.companyConfig?.profPrefix || 'PF-';

  const prodMap = new Map();
  records.forEach((r) => {
    const items = Array.isArray(r.prof.items) ? r.prof.items : [];
    items.forEach((it) => {
      const desc = String(it.desc || '').trim().toUpperCase();
      if (!desc) return;
      const qty = parseFloat(it.qty) || 1;
      const sale = qty * (parseFloat(it.price) || 0);
      const cost = qty * (parseFloat(it.cost) || 0);
      if (!prodMap.has(desc)) prodMap.set(desc, { desc, qty: 0, sales: 0, profit: 0 });
      const entry = prodMap.get(desc);
      entry.qty += qty;
      entry.sales += sale;
      entry.profit += sale - cost;
    });
  });

  const topProds = Array.from(prodMap.values())
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 5);

  const topProdEl = document.getElementById('dashTopProducts');
  if (topProdEl) {
    if (topProds.length === 0) {
      topProdEl.innerHTML = '<p class="text-xs text-slate-500 py-4 text-center">Sin productos registrados en este periodo.</p>';
    } else {
      topProdEl.innerHTML = topProds
        .map(
          (p, i) => `
          <div class="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/90">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-6 h-6 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 font-mono font-black text-[11px] flex items-center justify-center shrink-0">${i + 1}</span>
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-200 truncate" title="${escAttr(p.desc)}">${escAttr(p.desc)}</p>
                <span class="text-[10px] font-mono text-slate-400">${p.qty} und. vendidas</span>
              </div>
            </div>
            <div class="text-right shrink-0 font-mono">
              <span class="block text-xs font-black text-white">${sym} ${p.sales.toFixed(2)}</span>
              <span class="text-[10px] text-emerald-400 font-bold">+${sym} ${p.profit.toFixed(2)}</span>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  const clientMap = new Map();
  records.forEach((r) => {
    const name = (r.prof.clientName || 'SIN NOMBRE').trim().toUpperCase();
    if (!clientMap.has(name)) clientMap.set(name, { name, count: 0, sales: 0, profit: 0 });
    const entry = clientMap.get(name);
    entry.count += 1;
    entry.sales += r.total;
    entry.profit += r.profit;
  });

  const topClients = Array.from(clientMap.values())
    .sort((a, b) => b.sales - a.sales)
    .slice(0, 5);

  const topClientsEl = document.getElementById('dashTopClients');
  if (topClientsEl) {
    if (topClients.length === 0) {
      topClientsEl.innerHTML = '<p class="text-xs text-slate-500 py-4 text-center">Sin clientes registrados en este periodo.</p>';
    } else {
      topClientsEl.innerHTML = topClients
        .map(
          (cl, i) => `
          <div class="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-slate-950/70 border border-slate-800/90">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-6 h-6 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-mono font-black text-[11px] flex items-center justify-center shrink-0">${i + 1}</span>
              <div class="min-w-0">
                <p class="text-xs font-bold text-slate-200 truncate" title="${escAttr(cl.name)}">${escAttr(cl.name)}</p>
                <span class="text-[10px] font-mono text-slate-400">${cl.count} ${cl.count === 1 ? 'operación' : 'operaciones'}</span>
              </div>
            </div>
            <div class="text-right shrink-0 font-mono">
              <span class="block text-xs font-black text-white">${sym} ${cl.sales.toFixed(2)}</span>
              <span class="text-[10px] text-emerald-400 font-bold">+${sym} ${cl.profit.toFixed(2)}</span>
            </div>
          </div>
        `
        )
        .join('');
    }
  }

  const countText = document.getElementById('dashTableCountText');
  const tbody = document.getElementById('dashSalesTableBody');
  if (countText) {
    countText.innerText = `Mostrando ${records.length} ${records.length === 1 ? 'registro' : 'registros'} en el periodo`;
  }
  if (!tbody) return;

  if (records.length === 0) {
    /* DASH_SMART_EMPTY_BANNER */
    const totalInDb = state.proformasList.length;
    const extraHint = totalInDb > 0
      ? `<div class="mt-2 flex items-center justify-center gap-2 flex-wrap"><span class="text-xs text-slate-400">Tienes ${totalInDb} proforma(s) en Firebase fuera de este filtro.</span><button onclick="document.getElementById('dashStatusFilter').value='All'; window.applyDashCustomFilters('status'); window.setDashPreset('all');" class="px-3 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400/40 text-xs font-bold">Ver Todas</button></div>`
      : '<p class="text-xs text-slate-500 mt-1">Verifica la conexión en BD Proformas si esperabas ver registros.</p>';
    tbody.innerHTML = `<tr><td colspan="10" class="py-10 text-center text-slate-400 font-semibold">No hay operaciones que coincidan con los filtros seleccionados.${extraHint}</td></tr>`;
    return;
  }

  tbody.innerHTML = records
    .map((r) => {
      const p = r.prof;
      const dt = parseLocalDate(p.date);
      const dayLabel = dt
        ? `${WEEKDAYS_SHORT[dt.getDay()]} ${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${dt.getFullYear()}`
        : p.date || '--';
      const code = `${prefix}${cleanProformaCode(p.profNumber, prefix)}`;
      const margin = r.total > 0 ? (r.profit / r.total) * 100 : 0;

      const statusClass =
        p.status === 'Terminado'
          ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
          : p.status === 'Aprobado'
            ? 'bg-blue-500/15 text-blue-300 border-blue-400/35'
            : 'bg-slate-800 text-slate-300 border-slate-700';

      return `
        <tr class="hover:bg-slate-800/40 transition-colors">
          <td class="py-3 px-4 font-mono text-slate-200 whitespace-nowrap font-bold">${dayLabel}</td>
          <td class="py-3 px-4 font-mono text-cyan-300 whitespace-nowrap">${r.timeInfo.label}</td>
          <td class="py-3 px-4 font-mono font-black text-white whitespace-nowrap">${code}</td>
          <td class="py-3 px-4 font-semibold text-slate-200 max-w-[200px] truncate" title="${escAttr(p.clientName)}">${escAttr(p.clientName || 'Sin Nombre')}</td>
          <td class="py-3 px-4 whitespace-nowrap">
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full border ${r.category.badgeClass}">${r.category.label}</span>
          </td>
          <td class="py-3 px-4 text-center whitespace-nowrap">
            <select onchange="window.changeProformaStatus('${p.id}', this.value)" class="text-[10px] font-bold px-2 py-1 rounded-full border bg-slate-950 cursor-pointer focus:outline-none ${statusClass}">
              <option value="Solo Proforma" ${(p.status || 'Solo Proforma') === 'Solo Proforma' ? 'selected' : ''}>Solo Proforma</option>
              <option value="Aprobado" ${p.status === 'Aprobado' ? 'selected' : ''}>Aprobado</option>
              <option value="Terminado" ${p.status === 'Terminado' ? 'selected' : ''}>Terminado</option>
            </select>
          </td>
          <td class="py-3 px-4 text-right font-mono text-orange-300 whitespace-nowrap">${sym} ${r.cost.toFixed(2)}</td>
          <td class="py-3 px-4 text-right font-mono font-bold text-white whitespace-nowrap">${sym} ${r.total.toFixed(2)}</td>
          <td class="py-3 px-4 text-right font-mono whitespace-nowrap">
            <span class="font-black ${r.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${sym} ${r.profit.toFixed(2)}</span>
            <span class="block text-[10px] text-slate-400">${margin.toFixed(1)}%</span>
          </td>
          <td class="py-3 px-4 text-center whitespace-nowrap">
            <button onclick="window.openProformaFromDash('${p.id}')" class="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-400/30 text-[11px] font-bold transition-all" title="Cargar esta proforma en el editor">
              Abrir
            </button>
          </td>
        </tr>
      `;
    })
    .join('');
};

// MOTOR PRINCIPAL DEL DASHBOARD
export const renderDashboard = () => {
  const sym = state.companyConfig?.currencySymbol || 'S/';
  const subCompany = document.getElementById('dashSubtitleCompany');
  if (subCompany) {
    subCompany.innerText = `${state.companyConfig?.companyName || 'TU EMPRESA'} • Control multinivel de ventas, rentabilidad y rubros`;
  }

  const periodBadge = document.getElementById('dashActivePeriodBadge');
  if (periodBadge) periodBadge.innerText = getActivePeriodLabel();

  const inDateRangeAll = state.proformasList.filter(matchesDateFilter);
  const finishedInPeriod = inDateRangeAll.filter((p) => p.status === 'Terminado');
  const approvedPendingTotal = inDateRangeAll
    .filter((p) => p.status === 'Aprobado')
    .reduce((acc, p) => acc + getProformaExactTotal(p), 0);
  const conversionPct = inDateRangeAll.length > 0 ? (finishedInPeriod.length / inDateRangeAll.length) * 100 : 0;

  const q = (dashState.search || '').trim().toUpperCase();
  const records = inDateRangeAll
    .filter(matchesStatusFilter)
    .map((prof) => {
      const total = getProformaExactTotal(prof);
      const cost = getExactCost(prof);
      const profit = total - cost;
      const category = getProformaMainCategory(prof);
      const timeInfo = getRecordTimeInfo(prof);
      return { prof, total, cost, profit, category, timeInfo };
    })
    .filter((r) => {
      if (!q) return true;
      const inClient = String(r.prof.clientName || '').toUpperCase().includes(q);
      const inNum = String(r.prof.profNumber || '').toUpperCase().includes(q);
      const inCat = r.category.label.toUpperCase().includes(q);
      const inItems = (r.prof.items || []).some((it) => String(it.desc || '').toUpperCase().includes(q));
      return inClient || inNum || inCat || inItems;
    })
    .sort((a, b) => {
      const dDiff = String(b.prof.date || '').localeCompare(String(a.prof.date || ''));
      if (dDiff !== 0) return dDiff;
      return String(b.prof.createdAt || b.prof.updatedAt || '').localeCompare(
        String(a.prof.createdAt || a.prof.updatedAt || '')
      );
    });

  dashState.lastFilteredRecords = records;

  const totalSales = records.reduce((s, r) => s + r.total, 0);
  const totalCost = records.reduce((s, r) => s + r.cost, 0);
  const totalProfit = totalSales - totalCost;
  const totalUnits = records.reduce(
    (s, r) => s + (r.prof.items || []).reduce((acc, it) => acc + (parseFloat(it.qty) || 0), 0),
    0
  );
  const avgTicket = records.length > 0 ? totalSales / records.length : 0;
  const marginPct = totalSales > 0 ? (totalProfit / totalSales) * 100 : 0;
  const costPct = totalSales > 0 ? (totalCost / totalSales) * 100 : 0;
  const tier = computeBusinessTier(totalSales);

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.innerText = val;
  };

  setTxt('m_ven', `${sym} ${totalSales.toFixed(2)}`);
  setTxt('m_inv', `${sym} ${totalCost.toFixed(2)}`);
  setTxt('m_gan', `${sym} ${totalProfit.toFixed(2)}`);
  setTxt('dashOpsCount', `${records.length} ${records.length === 1 ? 'operación' : 'operaciones'}`);
  setTxt('dashAvgTicket', `Ticket: ${sym} ${avgTicket.toFixed(2)}`);
  setTxt('dashCostShare', `${costPct.toFixed(1)}% del ingreso`);
  setTxt('dashItemsSold', `${totalUnits} und.`);
  setTxt('dashMarginPct', `${marginPct.toFixed(1)}%`);
  setTxt('dashTierName', tier.name);
  setTxt('dashConversionRate', `Cierre: ${conversionPct.toFixed(0)}% (${finishedInPeriod.length}/${inDateRangeAll.length})`);
  setTxt('dashPendingPipeline', `Por cerrar: ${sym} ${approvedPendingTotal.toFixed(0)}`);

  const tierBar = document.getElementById('dashTierBar');
  if (tierBar) tierBar.style.width = `${tier.pct}%`;

  requestAnimationFrame(() => {
    drawTimelineChart(records);
    drawCategoryDonut(records);
  });

  renderLevel3Details(records);
  callbacks.refreshIcons();
};

export const setDashPreset = (preset) => {
  const now = new Date();
  dashState.preset = preset;

  if (preset === 'today') {
    const todayStr = toYMD(now);
    dashState.year = String(now.getFullYear());
    dashState.month = String(now.getMonth());
    dashState.dateFrom = todayStr;
    dashState.dateTo = todayStr;
  } else if (preset === 'month') {
    dashState.year = String(now.getFullYear());
    dashState.month = String(now.getMonth());
    dashState.dateFrom = '';
    dashState.dateTo = '';
  } else if (preset === 'year') {
    dashState.year = String(now.getFullYear());
    dashState.month = 'all';
    dashState.dateFrom = '';
    dashState.dateTo = '';
  } else if (preset === 'all') {
    dashState.year = 'all';
    dashState.month = 'all';
    dashState.dateFrom = '';
    dashState.dateTo = '';
  }

  syncFilterInputsUI();
  renderDashboard();
};

export const applyDashCustomFilters = (source) => {
  if (source === 'yearMonth') {
    dashState.year = document.getElementById('dashYearSelect')?.value || 'all';
    dashState.month = document.getElementById('dashMonthSelect')?.value || 'all';
    dashState.dateFrom = '';
    dashState.dateTo = '';
    dashState.preset = dashState.year === 'all' && dashState.month === 'all' ? 'all' : 'yearMonth';
  } else if (source === 'range') {
    dashState.dateFrom = document.getElementById('dashDateFrom')?.value || '';
    dashState.dateTo = document.getElementById('dashDateTo')?.value || '';
    dashState.preset = 'range';
  } else if (source === 'status') {
    dashState.statusFilter = document.getElementById('dashStatusFilter')?.value || 'Terminado';
  } else if (source === 'search') {
    dashState.search = document.getElementById('dashSearchInput')?.value || '';
  }

  syncFilterInputsUI();
  renderDashboard();
};

export const setDashLevelTab = (tab) => {
  dashState.activeLevelTab = tab;
  const s1 = document.getElementById('dashSection_n1');
  const s2 = document.getElementById('dashSection_n2');
  const s3 = document.getElementById('dashSection_n3');

  if (s1) s1.classList.toggle('hidden', tab !== 'all' && tab !== 'n1');
  if (s2) s2.classList.toggle('hidden', tab !== 'all' && tab !== 'n2');
  if (s3) s3.classList.toggle('hidden', tab !== 'all' && tab !== 'n3');

  document.querySelectorAll('.dash-level-tab').forEach((btn) => {
    btn.className = 'dash-level-tab px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all text-slate-400 hover:text-white';
  });
  const activeBtn = document.getElementById(`dashTab_${tab}`);
  if (activeBtn) {
    activeBtn.className = 'dash-level-tab px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all bg-cyan-500/20 text-cyan-300 border border-cyan-400/40';
  }

  if (tab === 'all' || tab === 'n2') {
    requestAnimationFrame(() => {
      drawTimelineChart(dashState.lastFilteredRecords);
      drawCategoryDonut(dashState.lastFilteredRecords);
    });
  }
};

export const exportDashCSV = () => {
  const rows = dashState.lastFilteredRecords || [];
  if (rows.length === 0) {
    callbacks.showToast('No hay registros en el periodo para exportar.');
    return;
  }
  const prefix = state.companyConfig?.profPrefix || 'PF-';
  const header = ['Fecha', 'Hora', 'Proforma', 'Cliente', 'DNI_RUC', 'Rubro', 'Estado', 'Costo', 'Venta', 'Ganancia', 'Margen_%'];
  const csvLines = [header.join(',')];

  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  rows.forEach((r) => {
    const margin = r.total > 0 ? ((r.profit / r.total) * 100).toFixed(1) : '0.0';
    csvLines.push(
      [
        esc(r.prof.date || ''),
        esc(r.timeInfo.label),
        esc(`${prefix}${cleanProformaCode(r.prof.profNumber, prefix)}`),
        esc(r.prof.clientName || ''),
        esc(r.prof.clientDoc || ''),
        esc(r.category.label),
        esc(r.prof.status || ''),
        r.cost.toFixed(2),
        r.total.toFixed(2),
        r.profit.toFixed(2),
        margin
      ].join(',')
    );
  });

  const blob = new Blob(['\uFEFF' + csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeBrand = (state.companyConfig?.appName || 'Dashboard').replace(/[^a-zA-Z0-9]/g, '_');
  a.href = url;
  a.download = `Reporte_Ventas_${safeBrand}_${toYMD(new Date())}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  callbacks.showToast(`Reporte CSV exportado (${rows.length} registros).`);
};

export const openProformaFromDash = (id) => {
  closeProfitModal();
  loadProforma(id);
};

export const openProfitModal = () => {
  populateYearSelector();
  syncFilterInputsUI();
  setDashLevelTab(dashState.activeLevelTab || 'all');
  document.getElementById('profitModal')?.classList.remove('hidden');

  if (!dashResizeBound) {
    dashResizeBound = true;
    window.addEventListener('resize', () => {
      const modal = document.getElementById('profitModal');
      if (modal && !modal.classList.contains('hidden')) {
        drawTimelineChart(dashState.lastFilteredRecords);
        drawCategoryDonut(dashState.lastFilteredRecords);
      }
    });
  }

  renderDashboard();
};

export const closeProfitModal = () => {
  document.getElementById('profitModal')?.classList.add('hidden');
};