import { state, callbacks } from '../config/state.js';
import {
  saveCatalogProductDoc,
  deleteCatalogProductDoc,
  setCloudStatus
} from '../services/firebaseService.js';
import { askConfirm } from '../ui/notifications.js';

export const openCatalogModal = () => {
  renderCatalogTable();
  document.getElementById('catalogModal')?.classList.remove('hidden');
};

export const closeCatalogModal = () => {
  document.getElementById('catalogModal')?.classList.add('hidden');
};

export const renderCatalogTable = () => {
  const tbody = document.getElementById('catalogTableBody');
  if (!tbody) return;
  const sym = state.companyConfig.currencySymbol || 'S/';
  tbody.innerHTML = '';

  if (state.productCatalog.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="py-6 text-center text-slate-400 font-medium">Aún no hay productos en el catálogo. Agrega uno arriba.</td></tr>`;
    return;
  }

  state.productCatalog.forEach((p) => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition-colors';
    tr.innerHTML = `
      <td class="py-3 px-4 font-semibold text-slate-800">${p.desc}</td>
      <td class="py-3 px-4 text-right text-orange-600 font-mono font-bold">${sym} ${(p.cost || 0).toFixed(2)}</td>
      <td class="py-3 px-4 text-right text-emerald-600 font-mono font-bold">${sym} ${(p.price || 0).toFixed(2)}</td>
      <td class="py-3 px-4 text-center">
        <button onclick="window.deleteCatalogItem('${p.id}')" class="text-slate-400 hover:text-red-500 p-1.5 rounded transition-colors">
          <i data-lucide="trash-2" class="w-4 h-4"></i>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });
  callbacks.refreshIcons();
};

export const updateDatalist = () => {
  const dl = document.getElementById('inventoryList');
  if (!dl) return;
  dl.innerHTML = '';
  const seen = new Set();
  state.productCatalog.forEach((p) => {
    const desc = (p.desc || '').trim().toUpperCase();
    if (desc && !seen.has(desc)) {
      seen.add(desc);
      const opt = document.createElement('option');
      opt.value = desc;
      dl.appendChild(opt);
    }
  });
};

export const addCatalogItem = async () => {
  const descEl = document.getElementById('cat_desc');
  const costEl = document.getElementById('cat_cost');
  const priceEl = document.getElementById('cat_price');
  const desc = descEl.value.trim().toUpperCase();
  const cost = parseFloat(costEl.value) || 0;
  const price = parseFloat(priceEl.value) || 0;

  if (!desc) {
    callbacks.showToast('Escribe la descripción del producto.');
    return;
  }
  if (!state.fbUser || !state.fbDb) {
    callbacks.showToast('Sin conexión activa con Firebase.');
    return;
  }

  descEl.value = '';
  costEl.value = '';
  priceEl.value = '';
  try {
    setCloudStatus('syncing');
    const newId = 'PROD_' + Date.now();
    await saveCatalogProductDoc(newId, {
      id: newId,
      desc,
      cost,
      price,
      createdAt: new Date().toISOString()
    });
    setCloudStatus('success');
    callbacks.showToast('Producto guardado en Firebase.');
  } catch (error) {
    console.error(error);
    setCloudStatus('error');
    callbacks.showToast('No se pudo guardar el producto.');
  }
};

export const deleteCatalogItem = (id) => {
  askConfirm('Eliminar Producto', '¿Deseas eliminar este producto del catálogo en Firebase?', async () => {
    if (!state.fbUser || !state.fbDb) return;
    try {
      setCloudStatus('syncing');
      await deleteCatalogProductDoc(id);
      setCloudStatus('success');
      callbacks.showToast('Producto eliminado.');
    } catch (e) {
      console.error(e);
      setCloudStatus('error');
    }
  });
};