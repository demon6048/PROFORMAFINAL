import { cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import {
  deleteProformaDoc,
  loadProformaImages,
  setCloudStatus
} from '../services/firebaseService.js';
import { saveAutoDraft } from '../services/draftService.js';
import { getProformaExactTotal, updatePreview } from '../canvas/proformaEngine.js';
import { setMode, renderItems, loadImagesIntoState } from './proformaForm.js';
import { askConfirm } from '../ui/notifications.js';

export const openHistory = () => {
  renderHistoryTable();
  document.getElementById('historyModal')?.classList.remove('hidden');
};

export const closeHistory = () => {
  document.getElementById('historyModal')?.classList.add('hidden');
};

export const renderHistoryTable = () => {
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
    tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-400 font-semibold">No se encontraron proformas registradas en Firebase.</td></tr>`;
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

    const statusBadge =
      prof.status === 'Terminado'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : prof.status === 'Aprobado'
          ? 'bg-blue-50 text-blue-700 border-blue-200'
          : 'bg-slate-100 text-slate-600 border-slate-200';

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition-colors';
    tr.innerHTML = `
      <td class="py-3 px-4 text-slate-500 font-medium whitespace-nowrap">${prof.date || '-'}</td>
      <td class="py-3 px-4 font-mono font-black text-brand-corp whitespace-nowrap">${prefix}${cleanCode}${photoBadge}</td>
      <td class="py-3 px-4 font-semibold text-slate-800">${prof.clientName || 'Sin Nombre'}</td>
      <td class="py-3 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">${sym} ${total.toFixed(2)}</td>
      <td class="py-3 px-4 text-center whitespace-nowrap">
        <span class="text-[11px] font-bold px-2.5 py-1 rounded-full border ${statusBadge}">${prof.status || 'Solo Proforma'}</span>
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

  // Limpia fotos anteriores de inmediato mientras se cargan las de esta proforma
  await loadImagesIntoState([]);

  setMode(prof.viewMode || 'detalle');
  renderItems();
  updatePreview();
  closeHistory();

  const codeLabel = `${prefix}${cleanProformaCode(prof.profNumber, prefix)}`;

  // Descarga las imágenes guardadas de la subcolección "images"
  setCloudStatus('syncing');
  const savedImages = await loadProformaImages(id);
  await loadImagesIntoState(savedImages);
  setCloudStatus('success');

  saveAutoDraft(true);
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
      if (!state.fbUser || !state.fbDb) return;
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