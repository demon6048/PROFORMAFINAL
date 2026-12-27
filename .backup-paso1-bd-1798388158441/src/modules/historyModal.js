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
           <span class="font-semibold leading-snug">${info.lastError}</span>
         </div>
         <button onclick="window.retryFirebaseConnection()" class="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shrink-0 transition-colors">
           Reintentar
         </button>
       </div>`
    : '';

  const legacyBlock =
    info.legacyCount > 0
      ? `<div class="mt-2.5 p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
           <span class="font-semibold">Se encontraron <b>${info.legacyCount} proforma(s)</b> guardadas en una ruta anterior (${info.legacyAppId}).</span>
           <button onclick="window.migrateLegacyProformas()" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 transition-colors">
             Recuperar Ahora
           </button>
         </div>`
      : '';

  bar.innerHTML = `
    <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          ${statusPill}
          <span class="font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">Proyecto: ${info.projectId}</span>
          <span class="font-mono text-[11px] text-slate-500 hidden lg:inline">Ruta: ${info.proformasPath}</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <span class="font-mono font-bold text-cyan-800 bg-cyan-50 px-2.5 py-1 rounded-lg border border-cyan-200">Proformas: ${info.proformasCount}</span>
          <span class="font-mono font-bold text-indigo-800 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">Catálogo: ${info.catalogCount}</span>
          <button onclick="window.forceReloadProformas()" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 transition-colors" title="Consultar nuevamente Firebase">
            <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Recargar BD
          </button>
          <button onclick="window.testFirebaseWriteRead()" class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[11px] inline-flex items-center gap-1 transition-colors" title="Probar permisos de lectura y escritura en Firestore">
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
  renderHistoryTable();
  document.getElementById('historyModal')?.classList.remove('hidden');
  callbacks.refreshIcons();
  // Consulta fresca a Firestore al abrir el modal para asegurar datos reales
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
        ? `Estado actualizado a "${newStatus}". Ya disponible en Contratos y Dashboard.`
        : `Estado actualizado a "${newStatus}".`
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
  tbody.innerHTML = '';

  const filtered = state.proformasList.filter(
    (p) =>
      !q ||
      String(p.clientName || '').toUpperCase().includes(q) ||
      String(p.profNumber || '').toUpperCase().includes(q) ||
      String(p.clientDoc || '').toUpperCase().includes(q)
  );

  if (filtered.length === 0) {
    const msg = state.fbLastError
      ? 'No se pudieron leer las proformas por un error de conexión. Revisa el aviso amarillo arriba.'
      : 'No se encontraron proformas registradas en esta base de datos Firebase. Pulsa "Probar BD" arriba para verificar permisos.';
    tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-500 font-semibold">${msg}</td></tr>`;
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
      ? `<span class="block text-[10px] font-mono text-slate-400">${prof.saleTime}</span>`
      : '';

    const st = prof.status || 'Solo Proforma';
    const selectStyle =
      st === 'Terminado'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : st === 'Aprobado'
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition-colors';
    tr.innerHTML = `
      <td class="py-3 px-4 text-slate-500 font-medium whitespace-nowrap">
        ${prof.date || '-'}
        ${timeTag}
      </td>
      <td class="py-3 px-4 font-mono font-black text-brand-corp whitespace-nowrap">${prefix}${cleanCode}${photoBadge}</td>
      <td class="py-3 px-4 font-semibold text-slate-800">${prof.clientName || 'Sin Nombre'}</td>
      <td class="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">${sym} ${total.toFixed(2)}</td>
      <td class="py-3 px-4 text-center whitespace-nowrap">
        <select onchange="window.changeProformaStatus('${prof.id}', this.value)" class="text-[11px] font-bold px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none ${selectStyle}">
          <option value="Solo Proforma" ${st === 'Solo Proforma' ? 'selected' : ''}>📝 Solo Proforma</option>
          <option value="Aprobado" ${st === 'Aprobado' ? 'selected' : ''}>👍 Aprobado</option>
          <option value="Terminado" ${st === 'Terminado' ? 'selected' : ''}>✅ Terminado</option>
        </select>
      </td>
      <td class="py-3 px-4 text-center whitespace-nowrap">
        <div class="inline-flex items-center gap-1.5">
          <button onclick="window.loadProforma('${prof.id}')" class="text-blue-600 hover:text-blue-800 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 font-bold text-xs inline-flex items-center gap-1 transition-colors">
            <i data-lucide="edit" class="w-3.5 h-3.5"></i> Cargar
          </button>
          <button onclick="window.deleteProformaRecord('${prof.id}', '${prefix}${cleanCode}')" class="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors" title="Eliminar proforma">
            <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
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
  pfEl.value = cleanProformaCode(prof.profNumber, prefix);
  pfEl.dataset.autoAssigned = '0';

  document.getElementById('f_date').value = prof.date || '';
  document.getElementById('f_status').value = prof.status || 'Solo Proforma';
  document.getElementById('f_clientName').value = prof.clientName === 'Sin Nombre' ? '' : prof.clientName || '';
  document.getElementById('f_clientDoc').value = prof.clientDoc || '';
  document.getElementById('f_clientPhone').value = prof.clientPhone || '';
  document.getElementById('f_clientAddress').value = prof.clientAddress || '';
  document.getElementById('f_generalDesc').value = prof.generalDesc || '';
  document.getElementById('f_manualCost').value = prof.manualCost || '';
  document.getElementById('f_manualTotal').value = prof.manualTotal || '';
  if (document.getElementById('cfg_igv')) document.getElementById('cfg_igv').checked = !!prof.applyIgv;

  document.getElementById('f_yape').value = prof.yape || c.walletDefaultNumber || '';
  document.getElementById('f_obsGarantia').value = prof.obsGarantia || c.defaultGarantia || '';
  document.getElementById('f_obsEntrega').value = prof.obsEntrega || c.defaultEntrega || '';
  document.getElementById('f_obsValidez').value = prof.obsValidez || c.defaultValidez || '';
  document.getElementById('f_obsNotas').value = prof.obsNotas || '';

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
