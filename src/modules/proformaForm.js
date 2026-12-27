import { cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import {
  computeNextProfNumber,
  ensureFirebaseReady,
  formatFirebaseErrorEs,
  saveProformaDoc,
  saveProformaImages,
  saveCatalogProductDoc,
  setCloudStatus,
  updateFirebaseDiagnosticUI
} from '../services/firebaseService.js';
import {
  restoreAutoDraft,
  clearAutoDraft,
  startAutoSaveLoop,
  markCurrentProformaAsSaved,
  computeImagesHash
} from '../services/draftService.js';
import { getCalculatedTotals, updatePreview } from '../canvas/proformaEngine.js';
import { applyCompanyConfigToUI } from './assetsManager.js';
import { askConfirm } from '../ui/notifications.js';

const compressEvidenceImage = (file, maxDim = 1100, quality = 0.78) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxDim / img.width, maxDim / img.height);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        let b64 = canvas.toDataURL('image/jpeg', quality);
        if (b64.length > 750000) {
          b64 = canvas.toDataURL('image/jpeg', 0.58);
        }

        const optimizedImg = new Image();
        optimizedImg.onload = () => resolve({ b64, img: optimizedImg });
        optimizedImg.onerror = () => resolve({ b64, img });
        optimizedImg.src = b64;
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

// Guarda los productos nuevos/actualizados de la proforma en la colección "products" de Firebase
const syncItemsToCatalog = async (itemsList) => {
  if (!state.fbUser || !state.fbDb || !Array.isArray(itemsList)) {
    return { added: 0, updated: 0 };
  }

  const uniqueMap = new Map();
  itemsList.forEach((item) => {
    const desc = String(item.desc || '').trim().toUpperCase();
    if (!desc || desc === '-' || desc.length < 2) return;
    uniqueMap.set(desc, {
      desc,
      cost: parseFloat(item.cost) || 0,
      price: parseFloat(item.price) || 0
    });
  });

  let added = 0;
  let updated = 0;
  let idx = 0;
  const rawDocs = Array.isArray(state.rawProductsDocs) ? state.rawProductsDocs : [];

  for (const [desc, entry] of uniqueMap.entries()) {
    const existing = rawDocs.find((p) => (p.desc || '').trim().toUpperCase() === desc);

    if (!existing) {
      const newId = `PROD_${Date.now()}_${idx++}`;
      await saveCatalogProductDoc(newId, {
        id: newId,
        desc,
        cost: entry.cost,
        price: entry.price,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      added++;
    } else {
      const nextCost = entry.cost > 0 ? entry.cost : existing.cost || 0;
      const nextPrice = entry.price > 0 ? entry.price : existing.price || 0;
      if (existing.deleted || nextCost !== (existing.cost || 0) || nextPrice !== (existing.price || 0)) {
        await saveCatalogProductDoc(existing.id, {
          id: existing.id,
          desc,
          cost: nextCost,
          price: nextPrice,
          createdAt: existing.createdAt || new Date().toISOString(),
          updatedAt: new Date().toISOString()
        });
        updated++;
      }
    }
  }

  return { added, updated };
};

// Deja el formulario completamente en blanco como "Nueva Proforma"
const resetFormFieldsToBlank = () => {
  const c = state.companyConfig;
  state.draftRestored = false;
  state.currentEditId = null;

  document
    .querySelectorAll(
      '#f_clientName, #f_clientDoc, #f_clientPhone, #f_clientAddress, #f_obsNotas, #f_generalDesc, #f_manualTotal, #f_manualCost'
    )
    .forEach((el) => {
      el.value = '';
    });

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };

  setVal('f_yape', c.walletDefaultNumber || '');
  setVal('f_obsGarantia', c.defaultGarantia || '');
  setVal('f_obsEntrega', c.defaultEntrega || '');
  setVal('f_obsValidez', c.defaultValidez || '');
  ['f_obsGarantia', 'f_obsEntrega', 'f_obsValidez', 'f_yape'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) delete el.dataset.userEdited;
  });

  setVal('f_status', 'Solo Proforma');
  const igvEl = document.getElementById('cfg_igv');
  if (igvEl) igvEl.checked = false;

  const now = new Date();
  setVal(
    'f_date',
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  );

  const pfEl = document.getElementById('f_profNumber');
  if (pfEl) {
    pfEl.value = computeNextProfNumber();
    pfEl.dataset.autoAssigned = '1';
  }

  state.proformaImages = [];
  state.proformaImageObjects = [];
  renderProformaImagesUI();
  state.items = [{ id: 1, qty: 1, desc: '', cost: 0, price: 0 }];

  setMode('detalle');
  renderItems();
};

export const initFormListeners = () => {
  ['f_obsGarantia', 'f_obsEntrega', 'f_obsValidez', 'f_yape'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', () => { el.dataset.userEdited = '1'; });
  });

  const pfEl = document.getElementById('f_profNumber');
  if (pfEl) {
    pfEl.addEventListener('input', () => {
      pfEl.dataset.autoAssigned = '0';
    });
  }

  const uploadInput = document.getElementById('image-upload-input');
  if (uploadInput) {
    uploadInput.addEventListener('change', function (e) {
      handleImageFiles(e.target.files);
      this.value = '';
    });
  }

  document.addEventListener('paste', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.clipboardData && e.clipboardData.items) {
      const cbItems = e.clipboardData.items;
      const imageFiles = [];
      for (let i = 0; i < cbItems.length; i++) {
        if (cbItems[i].type.indexOf('image') !== -1) {
          imageFiles.push(cbItems[i].getAsFile());
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        handleImageFiles(imageFiles);
      }
    }
  });
};

// Al entrar a la página SIEMPRE arranca en blanco (Nueva Proforma) + Autoguardado real cada 7s
export const initDefaults = async () => {
  applyCompanyConfigToUI(false);
  await restoreAutoDraft();
  resetFormFieldsToBlank();
  await clearAutoDraft();
  startAutoSaveLoop(() => saveProforma(null, { isAutoSave: true }));
};

export const setMode = (mode) => {
  state.viewMode = mode;
  const btnDetalle = document.getElementById('btnModeDetalle');
  const btnFinal = document.getElementById('btnModeFinal');
  const descContainer = document.getElementById('generalDescContainer');
  if (mode === 'detalle') {
    if (btnDetalle) btnDetalle.className = 'px-3 py-1.5 text-xs font-bold rounded-md shadow-sm bg-white text-brand-tech';
    if (btnFinal) btnFinal.className = 'px-3 py-1.5 text-xs font-semibold rounded-md text-slate-500 hover:text-slate-800 bg-transparent';
    if (descContainer) descContainer.classList.add('hidden');
  } else {
    if (btnFinal) btnFinal.className = 'px-3 py-1.5 text-xs font-bold rounded-md shadow-sm bg-white text-brand-tech';
    if (btnDetalle) btnDetalle.className = 'px-3 py-1.5 text-xs font-semibold rounded-md text-slate-500 hover:text-slate-800 bg-transparent';
    if (descContainer) descContainer.classList.remove('hidden');
  }
  updatePreview();
};

export const moveItemUp = (index) => {
  if (index > 0) {
    const temp = state.items[index];
    state.items[index] = state.items[index - 1];
    state.items[index - 1] = temp;
    renderItems();
  }
};

export const moveItemDown = (index) => {
  if (index < state.items.length - 1) {
    const temp = state.items[index];
    state.items[index] = state.items[index + 1];
    state.items[index + 1] = temp;
    renderItems();
  }
};

export const renderItems = () => {
  const tbody = document.getElementById('itemsBody');
  if (!tbody) return;
  tbody.innerHTML = '';
  state.items.forEach((item, index) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td class="pr-2 pb-3 text-center align-middle">
        <div class="flex flex-col gap-0.5 items-center justify-center">
          <button onclick="window.moveItemUp(${index})" class="text-slate-400 hover:text-brand-tech p-0.5"><i data-lucide="chevron-up" class="w-4 h-4"></i></button>
          <button onclick="window.moveItemDown(${index})" class="text-slate-400 hover:text-brand-tech p-0.5"><i data-lucide="chevron-down" class="w-4 h-4"></i></button>
        </div>
      </td>
      <td class="pr-2 pb-3"><input type="number" min="1" value="${item.qty}" onchange="window.updateItem(${item.id}, 'qty', this.value)" class="w-full min-w-[56px] border border-slate-200 bg-slate-50 focus:bg-white rounded-lg px-2 py-2 text-sm text-center font-mono font-bold no-spin"></td>
      <td class="pr-2 pb-3"><input type="text" id="desc_${item.id}" autocomplete="off" value="${String(item.desc || '').replace(/"/g, '&quot;')}" onfocus="window.openProductAutocomplete(${item.id}, this)" oninput="window.updateItem(${item.id}, 'desc', this.value); window.openProductAutocomplete(${item.id}, this)" onkeydown="window.handleProductAutocompleteKey(event)" class="w-full min-w-[220px] border border-slate-200 bg-slate-50 focus:bg-white rounded-lg px-3 py-2 text-sm font-medium"></td>
      <td class="pr-2 pb-3"><input type="number" step="0.01" id="cost_${item.id}" placeholder="0.00" value="${item.cost || ''}" oninput="window.updateItem(${item.id}, 'cost', this.value)" class="w-full min-w-[110px] bg-orange-50 border border-orange-200 text-orange-700 font-mono font-bold text-right rounded-lg px-2.5 py-2 text-sm no-spin"></td>
      <td class="pr-2 pb-3"><input type="number" step="0.01" id="price_${item.id}" placeholder="0.00" value="${item.price || ''}" oninput="window.updateItem(${item.id}, 'price', this.value)" class="w-full min-w-[110px] bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono font-bold text-right rounded-lg px-2.5 py-2 text-sm no-spin"></td>
      <td class="pb-3 text-right"><button onclick="window.removeItem(${item.id})" class="text-red-400 hover:text-red-600 p-1.5"><i data-lucide="x" class="w-4 h-4"></i></button></td>
    `;
    tbody.appendChild(tr);
  });
  callbacks.refreshIcons();
  updatePreview();
};

export const updateItem = (id, field, value) => {
  const item = state.items.find((i) => i.id === id);
  if (!item) return;
  if (field === 'desc') {
    item[field] = value.toUpperCase();
    const foundProd = state.productCatalog.find(
      (p) => (p.desc || '').toUpperCase() === value.trim().toUpperCase()
    );
    if (foundProd) {
      item.cost = foundProd.cost;
      item.price = foundProd.price;
      const cEl = document.getElementById(`cost_${id}`);
      const pEl = document.getElementById(`price_${id}`);
      if (cEl) cEl.value = foundProd.cost;
      if (pEl) pEl.value = foundProd.price;
    }
  } else {
    item[field] = parseFloat(value) || 0;
  }
  updatePreview();
};

export const addItemRow = () => {
  const newId = state.items.length > 0 ? Math.max(...state.items.map((i) => i.id)) + 1 : 1;
  state.items.push({ id: newId, qty: 1, desc: '', cost: 0, price: 0 });
  renderItems();
};

export const removeItem = (id) => {
  state.items = state.items.filter((i) => i.id !== id);
  if (state.items.length === 0) state.items.push({ id: 1, qty: 1, desc: '', cost: 0, price: 0 });
  renderItems();
};

export const handleImageFiles = async (files) => {
  const list = Array.from(files || []).filter(Boolean);
  if (list.length === 0) return;

  for (const file of list) {
    try {
      const { b64, img } = await compressEvidenceImage(file);
      state.proformaImages.push(b64);
      state.proformaImageObjects.push(img);
    } catch (err) {
      console.error('Error comprimiendo imagen anexa:', err);
      callbacks.showToast('No se pudo procesar una de las imágenes.');
    }
  }

  renderProformaImagesUI();
  updatePreview();
};

export const loadImagesIntoState = async (base64List = []) => {
  state.proformaImages = [];
  state.proformaImageObjects = [];

  if (!Array.isArray(base64List) || base64List.length === 0) {
    renderProformaImagesUI();
    updatePreview();
    if (state.currentEditId) markCurrentProformaAsSaved();
    return;
  }

  const loadedPairs = await Promise.all(
    base64List.map(
      (b64) =>
        new Promise((resolve) => {
          const img = new Image();
          img.onload = () => resolve({ b64, img });
          img.onerror = () => resolve(null);
          img.src = b64;
        })
    )
  );

  loadedPairs.filter(Boolean).forEach(({ b64, img }) => {
    state.proformaImages.push(b64);
    state.proformaImageObjects.push(img);
  });

  renderProformaImagesUI();
  updatePreview();
  if (state.currentEditId) markCurrentProformaAsSaved();
};

export const removeImage = (index) => {
  state.proformaImages.splice(index, 1);
  state.proformaImageObjects.splice(index, 1);
  renderProformaImagesUI();
  updatePreview();
};

export const renderProformaImagesUI = () => {
  const thumbContainer = document.getElementById('image-thumbnails');
  if (!thumbContainer) return;
  if (state.proformaImages.length === 0) {
    thumbContainer.classList.add('hidden');
    thumbContainer.innerHTML = '';
  } else {
    thumbContainer.classList.remove('hidden');
    thumbContainer.innerHTML = state.proformaImages
      .map(
        (src, index) => `
          <div class="relative aspect-square rounded-lg overflow-hidden border border-slate-200 group bg-slate-100">
            <img src="${src}" class="w-full h-full object-cover">
            <button onclick="window.removeImage(${index})" class="absolute top-1 right-1 bg-red-500 text-white rounded-md p-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-md"><i data-lucide="x" class="w-3 h-3"></i></button>
          </div>
        `
      )
      .join('');
    callbacks.refreshIcons();
  }
};

export const saveProforma = async (btn = null, options = {}) => {
  const isAutoSave = Boolean(options?.isAutoSave);

  if (btn?.disabled) return false;
  if (state.isSavingProforma) {
    if (isAutoSave) return false;
    // Si el usuario pulsó Guardar justo durante un autoguardado, esperar brevemente
    let waited = 0;
    while (state.isSavingProforma && waited < 4000) {
      await new Promise((r) => setTimeout(r, 150));
      waited += 150;
    }
    if (state.isSavingProforma) return false;
  }

  state.isSavingProforma = true;
  const oTxt = btn ? btn.innerHTML : '';

  try {
    if (btn && !isAutoSave) {
      btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Guardando...';
      btn.disabled = true;
      callbacks.refreshIcons();
    }

    const ready = await ensureFirebaseReady();
    if (!ready) {
      if (!isAutoSave) {
        callbacks.showToast(state.fbLastError || 'Sin conexión con Firebase. Abre BD Proformas para ver el diagnóstico.');
        if (btn) btn.innerHTML = '<i data-lucide="cloud-off" class="w-4 h-4"></i> Sin Red';
      }
      setCloudStatus('error');
      return false;
    }

    const totals = getCalculatedTotals();
    const qrEl = document.getElementById('f_yape_qr_url');
    const docId = state.currentEditId || 'PF_' + Date.now();
    const existingRecord = state.proformasList.find((p) => p.id === docId);
    const now = new Date();
    const nowIso = now.toISOString();
    const currentTime24 = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const prefix = state.companyConfig.profPrefix || 'PF-';

    const pfEl = document.getElementById('f_profNumber');
    const rawCode = pfEl?.value || computeNextProfNumber();
    const cleanCode = cleanProformaCode(rawCode, prefix) || computeNextProfNumber();
    const todayFallback = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const dataObj = {
      id: docId,
      profNumber: cleanCode,
      date: document.getElementById('f_date')?.value || todayFallback,
      saleTime: existingRecord?.saleTime || currentTime24,
      createdAt: existingRecord?.createdAt || nowIso,
      clientName: (document.getElementById('f_clientName')?.value || '').trim() || 'Sin Nombre',
      clientDoc: (document.getElementById('f_clientDoc')?.value || '').trim(),
      clientPhone: (document.getElementById('f_clientPhone')?.value || '').trim(),
      clientAddress: (document.getElementById('f_clientAddress')?.value || '').trim(),
      cost: Number(totals.cost) || 0,
      total: Number(totals.venta) || 0,
      profit: Number(totals.ganancia) || 0,
      status: document.getElementById('f_status')?.value || 'Solo Proforma',
      viewMode: state.viewMode || 'detalle',
      generalDesc: document.getElementById('f_generalDesc')?.value || '',
      manualCost: document.getElementById('f_manualCost')?.value || '',
      manualTotal: document.getElementById('f_manualTotal')?.value || '',
      applyIgv: !!document.getElementById('cfg_igv')?.checked,
      yape: document.getElementById('f_yape')?.value || state.companyConfig.walletDefaultNumber || '',
      yapeQrUrl: qrEl ? qrEl.value : '',
      obsGarantia: document.getElementById('f_obsGarantia')?.value || '',
      obsEntrega: document.getElementById('f_obsEntrega')?.value || '',
      obsValidez: document.getElementById('f_obsValidez')?.value || '',
      obsNotas: document.getElementById('f_obsNotas')?.value || '',
      imagesCount: state.proformaImages.length,
      items: state.items.map((i) => ({
        qty: parseFloat(i.qty) || 1,
        desc: (i.desc || '').trim().toUpperCase(),
        cost: parseFloat(i.cost) || 0,
        price: parseFloat(i.price) || 0
      })),
      updatedAt: nowIso
    };

    setCloudStatus('syncing');
    await saveProformaDoc(docId, dataObj);
    state.currentEditId = docId;
    if (pfEl) pfEl.dataset.autoAssigned = '0';

    // Sube fotos solo si realmente cambiaron desde el último guardado (ahorra lecturas/escrituras)
    let imgWarn = false;
    const nextImgHash = computeImagesHash();
    const imagesChanged = nextImgHash !== state.lastSavedImagesHash;
    if (imagesChanged && (state.proformaImages.length > 0 || (existingRecord?.imagesCount || 0) > 0)) {
      try {
        await saveProformaImages(docId, state.proformaImages);
      } catch (imgErr) {
        imgWarn = true;
        console.error('[ProformaTech DB] Aviso guardando fotos:', imgErr);
      }
    }

    // Sincroniza productos de la proforma con la colección "products" del Catálogo
    let added = 0;
    let updated = 0;
    try {
      const res = await syncItemsToCatalog(dataObj.items);
      added = res.added;
      updated = res.updated;
    } catch (catErr) {
      console.error('[ProformaTech DB] Aviso sincronizando productos:', catErr);
    }

    markCurrentProformaAsSaved();
    setCloudStatus('success');

    if (!isAutoSave) {
      if (btn) btn.innerHTML = '<i data-lucide="check" class="w-4 h-4"></i> ¡Guardado!';
      const extras = [];
      if (state.proformaImages.length > 0 && !imgWarn) extras.push(`${state.proformaImages.length} foto(s)`);
      if (added > 0) extras.push(`${added} prod. en Catálogo`);
      if (updated > 0) extras.push(`${updated} actualizado(s)`);
      if (imgWarn) extras.push('aviso en fotos');

      callbacks.showToast(
        extras.length > 0
          ? `Proforma ${prefix}${cleanCode} guardada (${extras.join(' • ')}).`
          : `Proforma ${prefix}${cleanCode} guardada en BD Proformas.`
      );
    }

    return true;
  } catch (e) {
    console.error('[ProformaTech DB] Error guardando proforma:', e);
    const niceErr = formatFirebaseErrorEs(e);
    state.fbLastError = niceErr;
    updateFirebaseDiagnosticUI();
    setCloudStatus('error');
    if (!isAutoSave) {
      callbacks.showToast(niceErr);
      if (btn) btn.innerHTML = '<i data-lucide="x" class="w-4 h-4"></i> Error';
    }
    return false;
  } finally {
    state.isSavingProforma = false;
    if (btn && !isAutoSave) {
      setTimeout(() => {
        btn.innerHTML = oTxt;
        btn.disabled = false;
        callbacks.refreshIcons();
      }, 2000);
    }
  }
};

export const clearForm = () => {
  askConfirm('Nueva Proforma', '¿Deseas limpiar el formulario actual para crear una nueva proforma?', async () => {
    resetFormFieldsToBlank();
    await clearAutoDraft();
    callbacks.showToast('Formulario listo para nueva proforma.');
  });
};
