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
  callbacks.refreshIcons();
};

export const closeCatalogModal = () => {
  document.getElementById('catalogModal')?.classList.add('hidden');
};

// Compatibilidad segura con referencias previas
export const updateDatalist = () => {};

export const renderCatalogTable = () => {
  const tbody = document.getElementById('catalogTableBody');
  if (!tbody) return;
  const sym = state.companyConfig.currencySymbol || 'S/';
  tbody.innerHTML = '';

  if (state.productCatalog.length === 0) {
    tbody.innerHTML = `<tr><td colspan="4" class="py-6 text-center text-slate-400 font-medium">Aún no hay productos en el catálogo. Agrega uno arriba o pulsa "Importar de Proformas".</td></tr>`;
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

  descEl.value = '';
  costEl.value = '';
  priceEl.value = '';
  try {
    setCloudStatus('syncing');
    const existing = state.productCatalog.find((p) => p.desc === desc);
    const prodId = existing ? existing.id : 'PROD_' + Date.now();
    await saveCatalogProductDoc(prodId, {
      id: prodId,
      desc,
      cost,
      price,
      updatedAt: new Date().toISOString()
    });
    setCloudStatus('success');
    callbacks.showToast(existing ? 'Producto actualizado en Catálogo.' : 'Producto guardado en Firebase.');
  } catch (error) {
    console.error(error);
    setCloudStatus('error');
    callbacks.showToast('No se pudo guardar el producto.');
  }
};

export const syncCatalogFromProformas = async (btn) => {
  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin"></i> Importando...';
    btn.disabled = true;
    callbacks.refreshIcons();
  }

  try {
    const existingDescs = new Set(state.productCatalog.map((p) => (p.desc || '').trim().toUpperCase()));
    const toImport = new Map();

    state.proformasList.forEach((pf) => {
      (pf.items || []).forEach((it) => {
        const desc = String(it.desc || '').trim().toUpperCase();
        if (!desc || desc === '-' || existingDescs.has(desc)) return;
        const cost = parseFloat(it.cost) || 0;
        const price = parseFloat(it.price) || 0;
        if (!toImport.has(desc) || price > 0) {
          toImport.set(desc, { desc, cost, price });
        }
      });
    });

    if (toImport.size === 0) {
      callbacks.showToast('Tu Catálogo ya tiene todos los productos de tus proformas.');
      return;
    }

    setCloudStatus('syncing');
    let idx = 0;
    for (const entry of toImport.values()) {
      const newId = `PROD_${Date.now()}_${idx++}`;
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
    callbacks.showToast(`Se importaron ${toImport.size} producto(s) históricos al Catálogo.`);
  } catch (err) {
    console.error('Error sincronizando catálogo:', err);
    setCloudStatus('error');
    callbacks.showToast('Error al importar productos históricos.');
  } finally {
    if (btn) {
      btn.innerHTML = origHtml;
      btn.disabled = false;
      callbacks.refreshIcons();
    }
  }
};

export const deleteCatalogItem = (id) => {
  askConfirm('Eliminar Producto', '¿Deseas eliminar este producto del catálogo en Firebase?', async () => {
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
