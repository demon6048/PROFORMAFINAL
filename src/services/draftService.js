import { state, callbacks } from '../config/state.js';

export const AUTOSAVE_INTERVAL_MS = 7000; // 7 segundos (entre 5s y 10s)

const getVal = (id) => String(document.getElementById(id)?.value || '').trim();

const setAutoSaveLabel = (text, colorClass = 'text-cyan-700') => {
  const txtEl = document.getElementById('autosaveText');
  const boxEl = document.getElementById('autosaveIndicator');
  if (txtEl) txtEl.innerText = text;
  if (boxEl) {
    boxEl.title = 'Autoguardado automático en BD Proformas cada 7 segundos cuando escribes datos';
    boxEl.className = `flex items-center gap-1 text-[10px] font-bold ${colorClass}`;
  }
};

// Determina si la proforma actual tiene datos reales (evita guardar proformas en blanco)
export const hasMeaningfulProformaData = () => {
  const clientName = getVal('f_clientName');
  const clientDoc = getVal('f_clientDoc');
  const generalDesc = getVal('f_generalDesc');
  const manualTotal = parseFloat(getVal('f_manualTotal')) || 0;
  const hasRealClient = Boolean(clientName && clientName.toUpperCase() !== 'SIN NOMBRE') || Boolean(clientDoc);
  const hasRealItems =
    Array.isArray(state.items) &&
    state.items.some((i) => {
      const d = String(i?.desc || '').trim();
      return Boolean(d && d !== '-') || (parseFloat(i?.price) || 0) > 0 || (parseFloat(i?.cost) || 0) > 0;
    });
  const hasImages = Array.isArray(state.proformaImages) && state.proformaImages.length > 0;

  return hasRealClient || hasRealItems || Boolean(generalDesc) || manualTotal > 0 || hasImages;
};

export const computeImagesHash = () => {
  const imgs = Array.isArray(state.proformaImages) ? state.proformaImages : [];
  return imgs.map((s) => `${s.length}:${s.slice(0, 24)}:${s.slice(-16)}`).join('|');
};

export const computeCurrentProformaHash = () => {
  const payload = {
    editId: state.currentEditId || '',
    profNumber: getVal('f_profNumber'),
    date: getVal('f_date'),
    status: getVal('f_status'),
    viewMode: state.viewMode || 'detalle',
    clientName: getVal('f_clientName'),
    clientDoc: getVal('f_clientDoc'),
    clientPhone: getVal('f_clientPhone'),
    clientAddress: getVal('f_clientAddress'),
    generalDesc: getVal('f_generalDesc'),
    manualCost: getVal('f_manualCost'),
    manualTotal: getVal('f_manualTotal'),
    applyIgv: Boolean(document.getElementById('cfg_igv')?.checked),
    yape: getVal('f_yape'),
    obsGarantia: getVal('f_obsGarantia'),
    obsEntrega: getVal('f_obsEntrega'),
    obsValidez: getVal('f_obsValidez'),
    obsNotas: getVal('f_obsNotas'),
    items: (state.items || []).map((i) => ({
      qty: parseFloat(i.qty) || 0,
      desc: String(i.desc || '').trim().toUpperCase(),
      cost: parseFloat(i.cost) || 0,
      price: parseFloat(i.price) || 0
    })),
    imagesHash: computeImagesHash()
  };
  return JSON.stringify(payload);
};

export const markCurrentProformaAsSaved = () => {
  state.lastSavedProformaHash = computeCurrentProformaHash();
  state.lastSavedImagesHash = computeImagesHash();
  state.lastDraftHash = state.lastSavedProformaHash;
};

// Al ingresar a la página SIEMPRE debe iniciar en blanco (Nueva Proforma)
export const restoreAutoDraft = async () => {
  state.draftRestored = false;
  try {
    if (typeof localStorage !== 'undefined') {
      Object.keys(localStorage).forEach((k) => {
        if (k.toLowerCase().includes('draft') && k.toLowerCase().includes('pf')) {
          localStorage.removeItem(k);
        }
      });
    }
  } catch (_) {}
  setAutoSaveLabel('Auto 7s', 'text-cyan-700');
  return false;
};

// Mantiene compatibilidad con llamadas existentes (ej. al cargar una proforma desde BD)
export const saveAutoDraft = async (markOnly = false) => {
  if (markOnly) {
    markCurrentProformaAsSaved();
    return;
  }
  if (!hasMeaningfulProformaData()) return;
  if (typeof callbacks.triggerAutoSaveProforma === 'function') {
    await callbacks.triggerAutoSaveProforma();
  }
};

export const clearAutoDraft = async () => {
  state.lastSavedProformaHash = '';
  state.lastSavedImagesHash = '';
  state.lastDraftHash = '';
  setAutoSaveLabel('Auto 7s', 'text-cyan-700');
};

export const stopAutoSaveLoop = () => {
  if (state.autoSaveIntervalId) {
    clearInterval(state.autoSaveIntervalId);
    state.autoSaveIntervalId = null;
  }
};

// Ejecuta un guardado real automático cada 7 segundos si hay cambios reales en el formulario
export const startAutoSaveLoop = (onAutoSaveFn = null) => {
  if (typeof onAutoSaveFn === 'function') {
    callbacks.triggerAutoSaveProforma = onAutoSaveFn;
  }
  stopAutoSaveLoop();
  setAutoSaveLabel('Auto 7s', 'text-cyan-700');

  state.autoSaveIntervalId = setInterval(async () => {
    try {
      if (state.isSavingProforma) return;
      if (!state.fbUser || !state.fbDb) return;
      if (!hasMeaningfulProformaData()) return;

      const currentHash = computeCurrentProformaHash();
      if (currentHash === state.lastSavedProformaHash) return;

      const runner = callbacks.triggerAutoSaveProforma;
      if (typeof runner !== 'function') return;

      setAutoSaveLabel('Guardando...', 'text-blue-600');
      const ok = await runner();
      if (ok) {
        const now = new Date();
        const hh = String(now.getHours()).padStart(2, '0');
        const mm = String(now.getMinutes()).padStart(2, '0');
        const ss = String(now.getSeconds()).padStart(2, '0');
        setAutoSaveLabel(`Auto ${hh}:${mm}:${ss}`, 'text-emerald-600');
      } else {
        setAutoSaveLabel('Auto 7s', 'text-amber-600');
      }
    } catch (err) {
      console.warn('[ProformaTech Autoguardado] Aviso:', err);
      setAutoSaveLabel('Auto 7s', 'text-amber-600');
    }
  }, AUTOSAVE_INTERVAL_MS);
};
