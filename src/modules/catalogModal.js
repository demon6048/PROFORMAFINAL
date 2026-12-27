import { state, callbacks } from '../config/state.js';
import {
  fetchProductsOnce,
  fetchProformasOnce,
  getCatalogDebugInfo,
  migrateLegacyProducts,
  saveCatalogProductDoc,
  deleteCatalogProductDoc,
  setCloudStatus
} from '../services/firebaseService.js';
import { askConfirm } from '../ui/notifications.js';

const escHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const renderCatalogDbStatusBar = () => {
  const bar = document.getElementById('catalogDbStatusBar');
  if (!bar) return;
  const info = getCatalogDebugInfo();

  const statusPill = info.connected
    ? `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200"><span class="w-2 h-2 rounded-full bg-emerald-500"></span>Conectado a BD</span>`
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
           <span class="font-semibold">Se encontraron <b>${info.legacyCount} producto(s)</b> en una ruta anterior (${escHtml(info.legacySourceLabel)}).</span>
           <button onclick="window.migrateLegacyProducts()" class="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shrink-0 transition-colors">
             Recuperar Productos
           </button>
         </div>`
      : '';

  const syncHintBtn =
    info.derivedFromProformasCount > 0
      ? `<button onclick="window.syncCatalogFromProformas(this)" class="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-bold text-[11px] inline-flex items-center gap-1 transition-colors" title="Guarda permanentemente en la colección products los ${info.derivedFromProformasCount} productos detectados en proformas">
           <i data-lucide="cloud-upload" class="w-3.5 h-3.5"></i> Fijar en BD (${info.derivedFromProformasCount})
         </button>`
      : '';

  bar.innerHTML = `
    <div class="bg-white border border-slate-200 rounded-xl p-3.5 shadow-sm">
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-2">
          ${statusPill}
          <span class="font-mono font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">BD: ${escHtml(info.projectId)}</span>
          <span class="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-lg border border-indigo-200">Total Productos: ${info.catalogCount}</span>
          <span class="hidden sm:inline font-mono text-[11px] text-slate-500">Proformas BD: ${info.proformasCount}</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button onclick="window.forceReloadCatalog()" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1 transition-colors">
            <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i> Recargar BD
          </button>
          ${syncHintBtn}
        </div>
      </div>
      ${errorBlock}
      ${legacyBlock}
    </div>
  `;
};

const resetCatalogEditUI = () => {
  const editIdEl = document.getElementById('cat_edit_id');
  const descEl = document.getElementById('cat_desc');
  const costEl = document.getElementById('cat_cost');
  const priceEl = document.getElementById('cat_price');
  const banner = document.getElementById('cat_edit_banner');
  const submitBtn = document.getElementById('cat_submit_btn');

  if (editIdEl) editIdEl.value = '';
  if (descEl) descEl.value = '';
  if (costEl) costEl.value = '';
  if (priceEl) priceEl.value = '';
  if (banner) banner.classList.add('hidden');
  if (submitBtn) {
    submitBtn.innerHTML = '<i data-lucide="plus" class="w-4 h-4"></i> <span>Agregar</span>';
    submitBtn.className = 'w-full px-4 py-2 rounded-xl bg-brand-corp hover:bg-brand-tech text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors';
  }
  callbacks.refreshIcons();
};

export const openCatalogModal = async () => {
  const modal = document.getElementById('catalogModal');
  if (!modal) {
    callbacks.showToast('No se encontró el modal de Catálogo.');
    return;
  }
  resetCatalogEditUI();
  renderCatalogTable();
  modal.classList.remove('hidden');
  callbacks.refreshIcons();

  // Consulta ambas colecciones en Firebase para mostrar el catálogo completo actualizado
  await Promise.allSettled([fetchProductsOnce(true), fetchProformasOnce(true)]);
  renderCatalogTable();
};

export const closeCatalogModal = () => {
  resetCatalogEditUI();
  document.getElementById('catalogModal')?.classList.add('hidden');
};

export const forceReloadCatalog = async () => {
  await Promise.allSettled([fetchProductsOnce(false), fetchProformasOnce(true)]);
  renderCatalogTable();
};

export const handleCatalogFormKey = (event) => {
  if (event && event.key === 'Enter') {
    event.preventDefault();
    addCatalogItem();
  }
};

export const updateDatalist = () => {};

export const renderCatalogTable = () => {
  renderCatalogDbStatusBar();
  const tbody = document.getElementById('catalogTableBody');
  if (!tbody) return;

  if (!tbody.dataset.actionsBound) {
    tbody.dataset.actionsBound = '1';
    tbody.addEventListener('click', (ev) => {
      const btn = ev.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const prodId = btn.dataset.id;
      if (!prodId) return;
      if (action === 'edit') editCatalogItem(prodId);
      else if (action === 'delete') deleteCatalogItem(prodId);
    });
  }

  const sym = state.companyConfig.currencySymbol || 'S/';
  const q = (document.getElementById('searchCatalog')?.value || '').trim().toUpperCase();
  tbody.innerHTML = '';

  const filtered = state.productCatalog.filter(
    (p) => !q || String(p.desc || '').toUpperCase().includes(q)
  );

  if (filtered.length === 0) {
    const emptyMsg = state.fbLastError
      ? 'No se pudieron leer los productos por un error de conexión. Revisa el aviso amarillo arriba.'
      : state.productCatalog.length > 0
        ? 'No hay productos que coincidan con tu búsqueda.'
        : 'Aún no hay productos registrados en tu Base de Datos. Agrega uno arriba o guarda una proforma.';
    tbody.innerHTML = `<tr><td colspan="5" class="py-10 px-4 text-center text-slate-500 font-semibold">${emptyMsg}</td></tr>`;
    callbacks.refreshIcons();
    return;
  }

  filtered.forEach((p) => {
    const cost = parseFloat(p.cost) || 0;
    const price = parseFloat(p.price) || 0;
    const profit = price - cost;
    const marginPct = price > 0 ? (profit / price) * 100 : 0;
    const profitClass = profit >= 0 ? 'text-emerald-700' : 'text-rose-600';
    const badgeClass =
      profit >= 0
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : 'bg-rose-50 text-rose-700 border-rose-200';
    const sourceBadge =
      p.source === 'proformas'
        ? '<span class="ml-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-700 border border-cyan-200">BD Proformas</span>'
        : '';

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/90 transition-colors';
    tr.innerHTML = `
      <td class="py-3 px-4 font-semibold text-slate-800">${escHtml(p.desc)}${sourceBadge}</td>
      <td class="py-3 px-4 text-right text-orange-600 font-mono font-bold whitespace-nowrap">${escHtml(sym)} ${cost.toFixed(2)}</td>
      <td class="py-3 px-4 text-right text-emerald-600 font-mono font-bold whitespace-nowrap">${escHtml(sym)} ${price.toFixed(2)}</td>
      <td class="py-3 px-4 text-right font-mono whitespace-nowrap">
        <span class="font-bold ${profitClass}">${escHtml(sym)} ${profit.toFixed(2)}</span>
        <span class="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${badgeClass}">${marginPct.toFixed(0)}%</span>
      </td>
      <td class="py-3 px-4 text-center whitespace-nowrap">
        <div class="inline-flex items-center gap-1">
          <button type="button" data-action="edit" data-id="${escHtml(p.id)}" class="text-blue-600 hover:text-blue-800 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 border border-blue-200 font-bold text-xs inline-flex items-center gap-1 transition-colors" title="Editar producto">
            <i data-lucide="pencil" class="w-3.5 h-3.5"></i> Editar
          </button>
          <button type="button" data-action="delete" data-id="${escHtml(p.id)}" class="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors" title="Eliminar producto">
            <i data-lucide="trash-2" class="w-4 h-4"></i>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  callbacks.refreshIcons();
};

export const editCatalogItem = (id) => {
  const prod = state.productCatalog.find((p) => p.id === id);
  if (!prod) return;

  const editIdEl = document.getElementById('cat_edit_id');
  const descEl = document.getElementById('cat_desc');
  const costEl = document.getElementById('cat_cost');
  const priceEl = document.getElementById('cat_price');
  const banner = document.getElementById('cat_edit_banner');
  const submitBtn = document.getElementById('cat_submit_btn');

  // Si provenía de proformas (BD_...), al actualizar creará su documento en la colección products
  if (editIdEl) editIdEl.value = prod.docId || '';
  if (descEl) {
    descEl.value = prod.desc || '';
    descEl.focus();
  }
  if (costEl) costEl.value = prod.cost || '';
  if (priceEl) priceEl.value = prod.price || '';
  if (banner) banner.classList.remove('hidden');
  if (submitBtn) {
    submitBtn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i> <span>Actualizar</span>';
    submitBtn.className = 'w-full px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors';
  }
  callbacks.refreshIcons();
};

export const cancelCatalogEdit = () => {
  resetCatalogEditUI();
};

export const addCatalogItem = async () => {
  const editIdEl = document.getElementById('cat_edit_id');
  const descEl = document.getElementById('cat_desc');
  const costEl = document.getElementById('cat_cost');
  const priceEl = document.getElementById('cat_price');

  const editingDocId = (editIdEl?.value || '').trim();
  const desc = (descEl?.value || '').trim().toUpperCase();
  const cost = parseFloat(costEl?.value) || 0;
  const price = parseFloat(priceEl?.value) || 0;

  if (!desc) {
    callbacks.showToast('Escribe la descripción del producto.');
    descEl?.focus();
    return;
  }

  try {
    setCloudStatus('syncing');
    const rawDocs = Array.isArray(state.rawProductsDocs) ? state.rawProductsDocs : [];
    const matchByDesc = rawDocs.find((p) => (p.desc || '').toUpperCase() === desc);
    const prodId = editingDocId || (matchByDesc ? matchByDesc.id : 'PROD_' + Date.now());
    const existing = rawDocs.find((p) => p.id === prodId);

    await saveCatalogProductDoc(prodId, {
      id: prodId,
      desc,
      cost,
      price,
      createdAt: existing?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    resetCatalogEditUI();
    setCloudStatus('success');
    callbacks.showToast(
      existing ? 'Producto actualizado en Firebase.' : 'Producto guardado en Catálogo.'
    );
  } catch (error) {
    console.error('[ProformaTech Catálogo] Error guardando producto:', error);
    setCloudStatus('error');
    callbacks.showToast('No se pudo guardar el producto en Firebase.');
  }
};

export const syncCatalogFromProformas = async (btn) => {
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Guardando...';
    btn.disabled = true;
    callbacks.refreshIcons();
  }

  try {
    const derived = state.productCatalog.filter((p) => p.source === 'proformas');
    if (derived.length === 0) {
      callbacks.showToast('Todos los productos ya están guardados en la colección products.');
      return;
    }

    setCloudStatus('syncing');
    for (let i = 0; i < derived.length; i++) {
      const entry = derived[i];
      if (btn) {
        btn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> ${i + 1}/${derived.length}...`;
        callbacks.refreshIcons();
      }
      const newId = `PROD_${Date.now()}_${i}`;
      await saveCatalogProductDoc(newId, {
        id: newId,
        desc: entry.desc,
        cost: entry.cost,
        price: entry.price,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }

    setCloudStatus('success');
    callbacks.showToast(`Se fijaron ${derived.length} producto(s) en Firebase.`);
  } catch (err) {
    console.error('[ProformaTech Catálogo] Error sincronizando:', err);
    setCloudStatus('error');
    callbacks.showToast('Error al fijar productos en Firebase.');
  } finally {
    if (btn) {
      btn.innerHTML = origHtml;
      btn.disabled = false;
      callbacks.refreshIcons();
    }
  }
};

export const deleteCatalogItem = (id) => {
  const prod = state.productCatalog.find((p) => p.id === id);
  const label = prod?.desc ? `"${prod.desc}"` : 'este producto';
  askConfirm('Eliminar Producto', `¿Deseas quitar ${label} del catálogo y del autocompletado?`, async () => {
    try {
      setCloudStatus('syncing');
      await deleteCatalogProductDoc(prod?.docId || id, prod?.desc || '');
      const editIdEl = document.getElementById('cat_edit_id');
      if (editIdEl && editIdEl.value === (prod?.docId || id)) resetCatalogEditUI();
      setCloudStatus('success');
      callbacks.showToast('Producto eliminado del catálogo.');
    } catch (e) {
      console.error('[ProformaTech Catálogo] Error eliminando producto:', e);
      setCloudStatus('error');
      callbacks.showToast('No se pudo eliminar el producto.');
    }
  });
};

export { migrateLegacyProducts };
