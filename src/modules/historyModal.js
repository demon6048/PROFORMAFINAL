import { cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import {
  deleteProformaDoc,
  fetchProformasOnce,
  getFirebaseDebugInfo,
  loadProformaImages,
  migrateLegacyProformas,
  testFirebaseWriteRead,
  updateProformaStatusDoc,
  setCloudStatus
} from '../services/firebaseService.js';
import { saveAutoDraft } from '../services/draftService.js';
import { getProformaExactTotal, updatePreview } from '../canvas/proformaEngine.js';
import { setMode, renderItems, loadImagesIntoState } from './proformaForm.js';
import { askConfirm } from '../ui/notifications.js';

const escHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const renderHistoryDbStatusBar = () => {
  const bar = document.getElementById('historyDbStatusBar');
  if (!bar) return;
  const info = getFirebaseDebugInfo();

  const statusPill = info.connected
    ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Conectado</span>`
    : `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200"><span class="w-2 h-2 rounded-full bg-rose-500"></span>Desconectado</span>`;

  const errorBlock = info.lastError
    ? `<div class="mt-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
         <div class="flex items-start gap-2">
           <i data-lucide="alert-triangle" class="w-4 h-4 text-amber-600 shrink-0 mt-0.5"></i>
           <span class="font-semibold leading-snug">${escHtml(info.lastError)}</span>
         </div>
         <button onclick="window.retryFirebaseConnection()" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 transition-colors">
           Reintentar
         </button>
       </div>`
    : '';

  const legacyBlock =
    info.legacyCount > 0
      ? `<div class="mt-2.5 p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
           <span class="font-semibold">Se encontraron <b>${info.legacyCount} proforma(s)</b> en una ruta anterior (${escHtml(info.legacySourceLabel)}).</span>
           <button onclick="window.migrateLegacyProformas()" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 transition-colors">
             Recuperar Proformas
           </button>
         </div>`
      : '';

  const soloCount = state.proformasList.filter((p) => (p.status || 'Solo Proforma') === 'Solo Proforma').length;
  const aprobCount = state.proformasList.filter((p) => p.status === 'Aprobado').length;
  const termCount = state.proformasList.filter((p) => p.status === 'Terminado').length;

  bar.innerHTML = `
    <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          ${statusPill}
          <span class="font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">BD: ${escHtml(info.projectId)}</span>
          <span class="font-mono text-[11px] font-bold text-slate-600 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200">Total: ${info.proformasCount}</span>
          <span class="hidden sm:inline font-mono text-[11px] text-slate-500">Solo Prof: ${soloCount} • Aprob: ${aprobCount} • Term: ${termCount}</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button onclick="window.forceReloadProformas()" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 transition-colors">
            <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Recargar BD
          </button>
          <button onclick="window.testFirebaseWriteRead()" class="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1 transition-colors">
            <i data-lucide="shield-check" class="w-3.5 h-3.5"></i> Probar BD
          </button>
        </div>
      </div>
      ${errorBlock}
      ${legacyBlock}
    </div>
  `;
};

export const forceReloadProformas = async () => {
  await fetchProformasOnce(false);
  renderHistoryTable();
};

export const openHistory = async () => {
  const modal = document.getElementById('historyModal');
  if (!modal) {
    callbacks.showToast('No se encontró el contenedor de BD Proformas.');
    return;
  }
  renderHistoryTable();
  modal.classList.remove('hidden');
  callbacks.refreshIcons();

  // Consulta directa a Firestore para asegurar que siempre muestre los datos reales
  await fetchProformasOnce(true);
  renderHistoryTable();
};

export const closeHistory = () => {
  document.getElementById('historyModal')?.classList.add('hidden');
};

export const changeProformaStatus = async (id, newStatus) => {
  if (!id) return;
  try {
    setCloudStatus('syncing');
    await updateProformaStatusDoc(id, newStatus);
    if (state.currentEditId === id) {
      const stEl = document.getElementById('f_status');
      if (stEl) stEl.value = newStatus;
    }
    setCloudStatus('success');
    callbacks.showToast(
      newStatus === 'Aprobado' || newStatus === 'Terminado'
        ? `Estado cambiado a "${newStatus}". Ya disponible en Contratos.`
        : `Estado cambiado a "${newStatus}".`
    );
  } catch (err) {
    console.error('Error actualizando estado:', err);
    setCloudStatus('error');
    callbacks.showToast('No se pudo actualizar el estado en Firebase.');
  }
};

export const renderHistoryTable = () => {
  renderHistoryDbStatusBar();
  const tbody = document.getElementById('dbTableBody');
  if (!tbody) return;

  const c = state.companyConfig;
  const prefix = c.profPrefix || 'PF-';
  const sym = c.currencySymbol || 'S/';
  const q = (document.getElementById('searchHistory')?.value || '').trim().toUpperCase();
  const statusFilter = document.getElementById('filterHistoryStatus')?.value || 'ALL';

  tbody.innerHTML = '';

  const filtered = state.proformasList.filter((p) => {
    const st = p.status || 'Solo Proforma';
    if (statusFilter !== 'ALL' && st !== statusFilter) return false;
    if (!q) return true;
    return (
      String(p.clientName || '').toUpperCase().includes(q) ||
      String(p.profNumber || '').toUpperCase().includes(q) ||
      String(p.clientDoc || '').toUpperCase().includes(q)
    );
  });

  if (filtered.length === 0) {
    const msg = state.fbLastError
      ? 'No se pudieron leer las proformas por un error de conexión. Revisa el aviso amarillo arriba.'
      : state.proformasList.length > 0
        ? 'No hay proformas que coincidan con tu búsqueda o filtro actual.'
        : 'Aún no hay proformas guardadas en esta base de datos. Pulsa "Probar BD" arriba para verificar conexión.';
    tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-slate-500 font-semibold">${msg}</td></tr>`;
    callbacks.refreshIcons();
    return;
  }

  filtered.forEach((prof) => {
    const total = getProformaExactTotal(prof);
    const cleanCode = cleanProformaCode(prof.profNumber, prefix);
    const imgCount = Number(prof.imagesCount) || 0;
    const photoBadge =
      imgCount > 0
        ? `<span class="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200" title="${imgCount} foto(s) adjunta(s)"><i data-lucide="image" class="w-3 h-3"></i>${imgCount}</span>`
        : '';

    const timeTag = prof.saleTime
      ? `<span class="block text-[10px] font-mono text-slate-400">${escHtml(prof.saleTime)}</span>`
      : '';

    const docSub = prof.clientDoc
      ? `<span class="block text-[11px] font-mono text-slate-400">${escHtml(prof.clientDoc)}</span>`
      : '';

    const st = prof.status || 'Solo Proforma';
    const selectStyle =
      st === 'Terminado'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
        : st === 'Aprobado'
          ? 'bg-blue-50 text-blue-700 border-blue-300'
          : 'bg-slate-100 text-slate-700 border-slate-300';

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/90 transition-colors';
    tr.innerHTML = `
      <td class="py-3 px-4 text-slate-600 font-medium whitespace-nowrap">
        ${escHtml(prof.date || '-')}
        ${timeTag}
      </td>
      <td class="py-3 px-4 font-mono font-black text-brand-corp whitespace-nowrap">
        ${escHtml(prefix)}${escHtml(cleanCode)}${photoBadge}
      </td>
      <td class="py-3 px-4 font-semibold text-slate-800">
        ${escHtml(prof.clientName || 'Sin Nombre')}
        ${docSub}
      </td>
      <td class="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
        ${escHtml(sym)} ${total.toFixed(2)}
      </td>
      <td class="py-3 px-4 text-center whitespace-nowrap">
        <select onchange="window.changeProformaStatus('${prof.id}', this.value)" class="text-[11px] font-bold px-2.5 py-1.5 rounded-full border cursor-pointer focus:outline-none ${selectStyle}">
          <option value="Solo Proforma" ${st === 'Solo Proforma' ? 'selected' : ''}>Solo Proforma</option>
          <option value="Aprobado" ${st === 'Aprobado' ? 'selected' : ''}>Aprobado</option>
          <option value="Terminado" ${st === 'Terminado' ? 'selected' : ''}>Terminado</option>
        </select>
      </td>
      <td class="py-3 px-4 text-center whitespace-nowrap">
        <div class="inline-flex items-center gap-1.5">
          <button onclick="window.loadProforma('${prof.id}')" class="text-blue-700 hover:text-blue-900 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 font-bold text-xs inline-flex items-center gap-1 transition-colors">
            <i data-lucide="edit" class="w-3.5 h-3.5"></i> Cargar
          </button>
          <button onclick="window.deleteProformaRecord('${prof.id}', '${escHtml(prefix)}${escHtml(cleanCode)}')" class="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors" title="Eliminar proforma">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  callbacks.refreshIcons();
};

export const loadProforma = async (id) => {
  const prof = state.proformasList.find((p) => p.id === id);
  if (!prof) return;
  const c = state.companyConfig;
  const prefix = c.profPrefix || 'PF-';
  state.currentEditId = id;

  const pfEl = document.getElementById('f_profNumber');
  if (pfEl) {
    pfEl.value = cleanProformaCode(prof.profNumber, prefix);
    pfEl.dataset.autoAssigned = '0';
  }

  const setVal = (elId, val) => {
    const el = document.getElementById(elId);
    if (el) el.value = val;
  };

  setVal('f_date', prof.date || '');
  setVal('f_status', prof.status || 'Solo Proforma');
  setVal('f_clientName', prof.clientName === 'Sin Nombre' ? '' : prof.clientName || '');
  setVal('f_clientDoc', prof.clientDoc || '');
  setVal('f_clientPhone', prof.clientPhone || '');
  setVal('f_clientAddress', prof.clientAddress || '');
  setVal('f_generalDesc', prof.generalDesc || '');
  setVal('f_manualCost', prof.manualCost || '');
  setVal('f_manualTotal', prof.manualTotal || '');
  if (document.getElementById('cfg_igv')) document.getElementById('cfg_igv').checked = !!prof.applyIgv;

  setVal('f_yape', prof.yape || c.walletDefaultNumber || '');
  setVal('f_obsGarantia', prof.obsGarantia || c.defaultGarantia || '');
  setVal('f_obsEntrega', prof.obsEntrega || c.defaultEntrega || '');
  setVal('f_obsValidez', prof.obsValidez || c.defaultValidez || '');
  setVal('f_obsNotas', prof.obsNotas || '');

  state.items =
    prof.items && prof.items.length > 0
      ? prof.items.map((i, idx) => ({
          id: idx + 1,
          qty: parseFloat(i.qty) || 1,
          desc: i.desc || '',
          cost: parseFloat(i.cost) || 0,
          price: parseFloat(i.price) || 0
        }))
      : [{ id: 1, qty: 1, desc: '', cost: 0, price: 0 }];

  await loadImagesIntoState([]);

  setMode(prof.viewMode || 'detalle');
  renderItems();
  updatePreview();
  closeHistory();

  const codeLabel = `${prefix}${cleanProformaCode(prof.profNumber, prefix)}`;

  setCloudStatus('syncing');
  const savedImages = await loadProformaImages(id);
  await loadImagesIntoState(savedImages);
  setCloudStatus('success');

  try {
    await saveAutoDraft(true);
  } catch (_) {}

  callbacks.showToast(
    savedImages.length > 0
      ? `Proforma ${codeLabel} cargada con ${savedImages.length} foto(s).`
      : `Proforma ${codeLabel} cargada.`
  );
};

export const deleteProformaRecord = (id, labelNum) => {
  askConfirm(
    'Eliminar Proforma',
    `¿Deseas eliminar permanentemente la proforma ${labelNum} y sus fotos de Firebase?`,
    async () => {
      try {
        setCloudStatus('syncing');
        await deleteProformaDoc(id);
        if (state.currentEditId === id) state.currentEditId = null;
        setCloudStatus('success');
        callbacks.showToast(`Proforma ${labelNum} eliminada.`);
      } catch (err) {
        console.error(err);
        setCloudStatus('error');
        callbacks.showToast('No se pudo eliminar la proforma.');
      }
    }
  );
};

export { migrateLegacyProformas, testFirebaseWriteRead };
