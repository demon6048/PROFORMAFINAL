import { getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { state, callbacks } from '../config/state.js';
import { getFirestorePathDoc } from './firebaseService.js';

export const buildCurrentDraftPayload = () => ({
  savedAt: new Date().toISOString(),
  currentEditId: state.currentEditId || null,
  profNumber: document.getElementById('f_profNumber')?.value || '',
  date: document.getElementById('f_date')?.value || '',
  status: document.getElementById('f_status')?.value || 'Solo Proforma',
  clientName: document.getElementById('f_clientName')?.value || '',
  clientDoc: document.getElementById('f_clientDoc')?.value || '',
  clientPhone: document.getElementById('f_clientPhone')?.value || '',
  clientAddress: document.getElementById('f_clientAddress')?.value || '',
  viewMode: state.viewMode || 'detalle',
  generalDesc: document.getElementById('f_generalDesc')?.value || '',
  manualCost: document.getElementById('f_manualCost')?.value || '',
  manualTotal: document.getElementById('f_manualTotal')?.value || '',
  applyIgv: !!document.getElementById('cfg_igv')?.checked,
  yape: document.getElementById('f_yape')?.value || state.companyConfig.walletDefaultNumber || '',
  obsGarantia: document.getElementById('f_obsGarantia')?.value || '',
  obsEntrega: document.getElementById('f_obsEntrega')?.value || '',
  obsValidez: document.getElementById('f_obsValidez')?.value || '',
  obsNotas: document.getElementById('f_obsNotas')?.value || '',
  layout: {
    mTop: document.getElementById('cfg_mTop')?.value || 14,
    mBottom: document.getElementById('cfg_mBottom')?.value || 16,
    mLeft: document.getElementById('cfg_mLeft')?.value || 14,
    mRight: document.getElementById('cfg_mRight')?.value || 14,
    bgOpacity: document.getElementById('cfg_bgOpacity')?.value || 100,
    glassOpacity: document.getElementById('cfg_glassOpacity')?.value || 72
  },
  items: Array.isArray(state.items) ? state.items : [{ id: 1, qty: 1, desc: '', cost: 0, price: 0 }]
});

export const saveAutoDraft = async (silent = true) => {
  if (!state.appDataInitialized || !state.fbUser || !state.fbDb) return;
  try {
    const draft = buildCurrentDraftPayload();
    const compareObj = { ...draft, savedAt: '' };
    const currentHash = JSON.stringify(compareObj);
    if (currentHash === state.lastDraftHash) return;
    state.lastDraftHash = currentHash;

    await setDoc(getFirestorePathDoc('drafts', 'active_draft'), draft);

    const textEl = document.getElementById('autosaveText');
    if (textEl) {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      const ss = String(now.getSeconds()).padStart(2, '0');
      textEl.innerText = `Cloud ${hh}:${mm}:${ss}`;
    }
    if (!silent) callbacks.showToast('Borrador sincronizado en Firebase.');
  } catch (err) {
    console.warn('No se pudo autoguardar borrador en Firebase:', err);
  }
};

export const restoreAutoDraft = async () => {
  if (!state.fbUser || !state.fbDb) return false;
  try {
    const snap = await getDoc(getFirestorePathDoc('drafts', 'active_draft'));
    if (!snap.exists()) return false;
    const draft = snap.data();

    const hasItemsContent =
      Array.isArray(draft.items) &&
      draft.items.some(
        (it) =>
          (it.desc && it.desc.trim() !== '') ||
          (parseFloat(it.price) || 0) > 0 ||
          (parseFloat(it.cost) || 0) > 0
      );
    const hasClientContent = Boolean(
      (draft.clientName && draft.clientName.trim() !== '') ||
        (draft.clientDoc && draft.clientDoc.trim() !== '') ||
        (draft.clientPhone && draft.clientPhone.trim() !== '')
    );
    const hasManualContent = Boolean(
      (draft.manualTotal && String(draft.manualTotal).trim() !== '') ||
        (draft.obsNotas && draft.obsNotas.trim() !== '')
    );

    if (!hasItemsContent && !hasClientContent && !hasManualContent) return false;

    state.currentEditId = draft.currentEditId || null;
    if (draft.profNumber) {
      const pfEl = document.getElementById('f_profNumber');
      pfEl.value = draft.profNumber;
      pfEl.dataset.autoAssigned = '0';
    }
    if (draft.date) document.getElementById('f_date').value = draft.date;
    if (draft.status) document.getElementById('f_status').value = draft.status;
    document.getElementById('f_clientName').value = draft.clientName || '';
    document.getElementById('f_clientDoc').value = draft.clientDoc || '';
    document.getElementById('f_clientPhone').value = draft.clientPhone || '';
    document.getElementById('f_clientAddress').value = draft.clientAddress || '';
    if (draft.generalDesc !== undefined) document.getElementById('f_generalDesc').value = draft.generalDesc;
    document.getElementById('f_manualCost').value = draft.manualCost || '';
    document.getElementById('f_manualTotal').value = draft.manualTotal || '';
    if (document.getElementById('cfg_igv')) document.getElementById('cfg_igv').checked = !!draft.applyIgv;
    if (draft.yape) document.getElementById('f_yape').value = draft.yape;
    if (draft.obsGarantia) document.getElementById('f_obsGarantia').value = draft.obsGarantia;
    if (draft.obsEntrega) document.getElementById('f_obsEntrega').value = draft.obsEntrega;
    if (draft.obsValidez) document.getElementById('f_obsValidez').value = draft.obsValidez;
    document.getElementById('f_obsNotas').value = draft.obsNotas || '';

    if (draft.layout) {
      if (draft.layout.mTop) document.getElementById('cfg_mTop').value = draft.layout.mTop;
      if (draft.layout.mBottom) document.getElementById('cfg_mBottom').value = draft.layout.mBottom;
      if (draft.layout.mLeft) document.getElementById('cfg_mLeft').value = draft.layout.mLeft;
      if (draft.layout.mRight) document.getElementById('cfg_mRight').value = draft.layout.mRight;
      if (draft.layout.bgOpacity) document.getElementById('cfg_bgOpacity').value = draft.layout.bgOpacity;
      if (draft.layout.glassOpacity) document.getElementById('cfg_glassOpacity').value = draft.layout.glassOpacity;
    }

    if (Array.isArray(draft.items) && draft.items.length > 0) {
      state.items = draft.items.map((it, idx) => ({
        id: it.id || idx + 1,
        qty: parseFloat(it.qty) || 1,
        desc: it.desc || '',
        cost: parseFloat(it.cost) || 0,
        price: parseFloat(it.price) || 0
      }));
    }

    state.draftRestored = true;
    callbacks.setMode(draft.viewMode || 'detalle');
    callbacks.renderItems();
    callbacks.showToast('Borrador en la nube restaurado automáticamente.');
    return true;
  } catch (err) {
    console.warn('Error restaurando borrador de Firebase:', err);
    return false;
  }
};

export const clearAutoDraft = async () => {
  if (!state.fbUser || !state.fbDb) return;
  try {
    await deleteDoc(getFirestorePathDoc('drafts', 'active_draft'));
  } catch (_) {}
  state.lastDraftHash = '';
};

export const startAutoSaveLoop = () => {
  if (state.autoSaveIntervalId) clearInterval(state.autoSaveIntervalId);
  state.autoSaveIntervalId = setInterval(() => {
    saveAutoDraft(true);
  }, 5000);
};