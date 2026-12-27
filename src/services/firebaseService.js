import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  onSnapshot
} from 'firebase/firestore';

import { EMBEDDED_FIREBASE_CONFIG } from '../config/firebaseConfig.js';
import { DEFAULT_COMPANY_CONFIG, withTimeout } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';

let initPromiseInFlight = null;

// Sanitiza undefined y NaN antes de escribir en Firestore
export const sanitizeForFirestore = (value) => {
  if (value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (Array.isArray(value)) return value.map((item) => sanitizeForFirestore(item));
  if (value && typeof value === 'object') {
    const clean = {};
    Object.entries(value).forEach(([k, v]) => {
      if (v !== undefined) {
        clean[k] = sanitizeForFirestore(v);
      }
    });
    return clean;
  }
  return value;
};

export const getFirestorePathCollection = (collectionName, customAppId = null) =>
  collection(state.fbDb, 'artifacts', customAppId || state.fbAppId, 'public', 'data', collectionName);

export const getFirestorePathDoc = (collectionName, docId, customAppId = null) =>
  doc(state.fbDb, 'artifacts', customAppId || state.fbAppId, 'public', 'data', collectionName, docId);

const getProformaImagesCollection = (proformaId) =>
  collection(state.fbDb, 'artifacts', state.fbAppId, 'public', 'data', 'proformas', proformaId, 'images');

const normalizeProformaRecord = (docId, raw) => {
  let parsedItems = raw?.items;
  if (typeof parsedItems === 'string') {
    try {
      parsedItems = JSON.parse(parsedItems);
    } catch (_) {
      parsedItems = [];
    }
  }
  return {
    ...raw,
    id: docId,
    status: raw?.status || 'Solo Proforma',
    items: Array.isArray(parsedItems) ? parsedItems : []
  };
};

// Valida estrictamente que un documento sea un producto y nunca una proforma
const normalizeProductRecord = (docId, raw) => {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.profNumber || raw.clientName || Array.isArray(raw.items)) return null;

  const rawDesc = raw.desc ?? raw.descripcion ?? raw.description ?? raw.name ?? raw.nombre ?? '';
  if (typeof rawDesc !== 'string' || !rawDesc.trim()) return null;

  const costVal = parseFloat(raw.cost ?? raw.costo ?? 0);
  const priceVal = parseFloat(raw.price ?? raw.precio ?? 0);

  return {
    id: docId,
    desc: rawDesc.trim().toUpperCase(),
    cost: Number.isFinite(costVal) ? costVal : 0,
    price: Number.isFinite(priceVal) ? priceVal : 0,
    deleted: Boolean(raw.deleted),
    createdAt: raw.createdAt || '',
    updatedAt: raw.updatedAt || ''
  };
};

const makeDerivedProductId = (desc) => {
  let hash = 5381;
  for (let i = 0; i < desc.length; i++) {
    hash = ((hash << 5) + hash + desc.charCodeAt(i)) >>> 0;
  }
  return `BD_${hash.toString(36)}`;
};

const sortProformasList = (list) =>
  [...list].sort((a, b) => {
    const dA = new Date(a.date || 0).getTime() || 0;
    const dB = new Date(b.date || 0).getTime() || 0;
    if (dB !== dA) return dB - dA;
    const uDiff = String(b.updatedAt || b.createdAt || '').localeCompare(
      String(a.updatedAt || a.createdAt || '')
    );
    if (uDiff !== 0) return uDiff;
    return String(b.profNumber || '').localeCompare(String(a.profNumber || ''));
  });

const sortCatalogList = (list) =>
  [...list].sort((a, b) => String(a.desc || '').localeCompare(String(b.desc || '')));

const safeCall = (fn) => {
  try {
    if (typeof fn === 'function') fn();
  } catch (err) {
    console.warn('[ProformaTech] Aviso refrescando vista secundaria:', err);
  }
};

/**
 * Unifica en tiempo real TODOS los productos de tu Base de Datos:
 *  1) Productos usados en cualquier proforma guardada en BD (conservando el último precio)
 *  2) Productos guardados en la colección "products" (tienen prioridad de precio/edición)
 *  3) Respeta eliminaciones (deleted: true) para que un producto borrado no reaparezca
 */
export const rebuildUnifiedProductCatalog = () => {
  const byDesc = new Map();

  // Paso 1: Extraer productos desde BD Proformas en orden cronológico (el más reciente gana)
  const chronological = [...state.proformasList].sort((a, b) => {
    const dDiff = String(a.date || '').localeCompare(String(b.date || ''));
    if (dDiff !== 0) return dDiff;
    return String(a.updatedAt || a.createdAt || '').localeCompare(
      String(b.updatedAt || b.createdAt || '')
    );
  });

  chronological.forEach((pf) => {
    const items = Array.isArray(pf.items) ? pf.items : [];
    items.forEach((it) => {
      const desc = String(it?.desc || '').trim().toUpperCase();
      if (!desc || desc === '-' || desc.length < 2) return;
      const cost = parseFloat(it?.cost) || 0;
      const price = parseFloat(it?.price) || 0;
      const prev = byDesc.get(desc);
      byDesc.set(desc, {
        id: prev?.id || makeDerivedProductId(desc),
        desc,
        cost: cost > 0 ? cost : prev?.cost || 0,
        price: price > 0 ? price : prev?.price || 0,
        source: 'proformas',
        docId: null
      });
    });
  });

  // Paso 2: Aplicar documentos explícitos de la colección "products" en Firestore
  const rawDocs = Array.isArray(state.rawProductsDocs) ? state.rawProductsDocs : [];
  rawDocs.forEach((prod) => {
    if (!prod || !prod.desc) return;
    if (prod.deleted) {
      byDesc.delete(prod.desc);
      return;
    }
    const prev = byDesc.get(prod.desc);
    byDesc.set(prod.desc, {
      id: prod.id,
      desc: prod.desc,
      cost: prod.cost > 0 ? prod.cost : prev?.cost || 0,
      price: prod.price > 0 ? prod.price : prev?.price || 0,
      source: 'products',
      docId: prod.id
    });
  });

  state.productCatalog = sortCatalogList(Array.from(byDesc.values()));
  safeCall(callbacks.renderCatalogTable);
};

export const computeNextProfNumber = () => {
  let maxN = 0;
  state.proformasList.forEach((p) => {
    const m = String(p.profNumber || '').match(/(\d+)$/);
    if (m && parseInt(m[1], 10) > maxN) maxN = parseInt(m[1], 10);
  });
  return String(maxN + 1).padStart(4, '0');
};

export const notifyProformasUpdated = () => {
  // Alimenta automáticamente el Catálogo y el Autocompletado con los productos de las proformas
  rebuildUnifiedProductCatalog();

  const inputProf = document.getElementById('f_profNumber');
  if (
    inputProf &&
    (!inputProf.value ||
      inputProf.value === '...' ||
      (!state.currentEditId && inputProf.dataset.autoAssigned === '1'))
  ) {
    inputProf.value = computeNextProfNumber();
    inputProf.dataset.autoAssigned = '1';
  }

  safeCall(callbacks.renderHistoryTable);
  safeCall(callbacks.updateClientDatalists);
  safeCall(callbacks.renderContractTable);
  safeCall(callbacks.updatePreview);

  const dashModal = document.getElementById('profitModal');
  if (dashModal && !dashModal.classList.contains('hidden')) {
    safeCall(callbacks.renderDashboard);
  }
};

export const upsertProformaInLocalState = (dataObj) => {
  if (!dataObj || !dataObj.id) return;
  const normalized = normalizeProformaRecord(dataObj.id, dataObj);
  const idx = state.proformasList.findIndex((p) => p.id === normalized.id);
  if (idx >= 0) {
    state.proformasList[idx] = { ...state.proformasList[idx], ...normalized };
  } else {
    state.proformasList.unshift(normalized);
  }
  state.proformasList = sortProformasList(state.proformasList);
  notifyProformasUpdated();
};

export const removeProformaFromLocalState = (docId) => {
  state.proformasList = state.proformasList.filter((p) => p.id !== docId);
  notifyProformasUpdated();
};

export const upsertProductInLocalState = (prodObj) => {
  if (!prodObj || !prodObj.id) return;
  const normalized = normalizeProductRecord(prodObj.id, prodObj);
  if (!normalized) return;
  if (!Array.isArray(state.rawProductsDocs)) state.rawProductsDocs = [];
  const idx = state.rawProductsDocs.findIndex((p) => p.id === normalized.id);
  if (idx >= 0) {
    state.rawProductsDocs[idx] = { ...state.rawProductsDocs[idx], ...normalized };
  } else {
    state.rawProductsDocs.push(normalized);
  }
  rebuildUnifiedProductCatalog();
};

export const removeProductFromLocalState = (prodId) => {
  if (!Array.isArray(state.rawProductsDocs)) state.rawProductsDocs = [];
  state.rawProductsDocs = state.rawProductsDocs.filter((p) => p.id !== prodId);
  rebuildUnifiedProductCatalog();
};

export const getFirebaseDebugInfo = () => ({
  connected: Boolean(state.fbUser && state.fbDb),
  projectId: state.fbProjectId || EMBEDDED_FIREBASE_CONFIG.projectId || '--',
  appId: state.fbAppId || '--',
  uid: state.fbUser?.uid || null,
  proformasPath: `artifacts/${state.fbAppId || '--'}/public/data/proformas`,
  productsPath: `artifacts/${state.fbAppId || '--'}/public/data/products`,
  proformasCount: state.proformasList.length,
  catalogCount: state.productCatalog.length,
  lastError: state.fbLastError || '',
  legacySourceLabel: state.fbLegacySourceLabel || '',
  legacyCount: state.fbLegacyCount || 0
});

export const getCatalogDebugInfo = () => ({
  connected: Boolean(state.fbUser && state.fbDb),
  projectId: state.fbProjectId || EMBEDDED_FIREBASE_CONFIG.projectId || '--',
  productsPath: `artifacts/${state.fbAppId || '--'}/public/data/products`,
  catalogCount: state.productCatalog.length,
  savedProductsCount: state.productCatalog.filter((p) => p.source === 'products').length,
  derivedFromProformasCount: state.productCatalog.filter((p) => p.source === 'proformas').length,
  proformasCount: state.proformasList.length,
  lastError: state.fbLastError || '',
  legacySourceLabel: state.fbLegacyProductsSourceLabel || '',
  legacyCount: state.fbLegacyProductsCount || 0
});

export const setCloudStatus = (status) => {
  const ind = document.getElementById('cloudSyncIndicator');
  const badge = document.getElementById('fbStatusBadge');
  if (!ind) return;

  if (status === 'syncing') {
    ind.innerHTML = `<i data-lucide="refresh-cw" class="w-3 h-3 text-blue-500 animate-spin"></i> <span class="text-[10px] text-blue-600 font-bold uppercase">Sincronizando...</span>`;
  } else if (status === 'success') {
    ind.innerHTML = `<i data-lucide="check-circle" class="w-3 h-3 text-emerald-500"></i> <span class="text-[10px] text-emerald-600 font-bold uppercase">Firebase Activo</span>`;
    if (badge) {
      badge.className = 'text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
      badge.innerText = 'Firebase Conectado';
    }
    setTimeout(() => {
      ind.innerHTML = `<div class="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"></div> <span class="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Firebase</span>`;
      safeCall(callbacks.refreshIcons);
    }, 2600);
  } else if (status === 'error') {
    ind.innerHTML = `<i data-lucide="cloud-off" class="w-3 h-3 text-red-500"></i> <span class="text-[10px] text-red-600 font-bold uppercase">Sin Conexión</span>`;
    if (badge) {
      badge.className = 'text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200';
      badge.innerText = 'Error de Conexión';
    }
  }
  safeCall(callbacks.refreshIcons);
};

export const clearFirestoreListeners = () => {
  state.fbUnsubscribers.forEach((unsub) => {
    try {
      if (typeof unsub === 'function') unsub();
    } catch (_) {}
  });
  state.fbUnsubscribers = [];
};

export const updateFirebaseDiagnosticUI = () => {
  const projEl = document.getElementById('fbInfoProjectId');
  const infoAppEl = document.getElementById('fbInfoAppId');
  const infoUidEl = document.getElementById('fbInfoUserId');
  const diagBox = document.getElementById('fbDiagnosticBox');
  const diagText = document.getElementById('fbDiagnosticText');

  if (projEl) projEl.innerText = state.fbProjectId || '--';
  if (infoAppEl) infoAppEl.innerText = state.fbAppId || '--';
  if (infoUidEl) infoUidEl.innerText = state.fbUser?.uid || 'Sin autenticar';

  if (diagBox && diagText) {
    if (state.fbLastError) {
      diagText.innerText = state.fbLastError;
      diagBox.classList.remove('hidden');
    } else {
      diagBox.classList.add('hidden');
    }
  }

  const historyModal = document.getElementById('historyModal');
  if (historyModal && !historyModal.classList.contains('hidden')) {
    safeCall(callbacks.renderHistoryTable);
  }
  const catalogModal = document.getElementById('catalogModal');
  if (catalogModal && !catalogModal.classList.contains('hidden')) {
    safeCall(callbacks.renderCatalogTable);
  }
  safeCall(callbacks.refreshIcons);
};

export const formatFirebaseErrorEs = (err) => {
  const code = err?.code || '';
  const msg = err?.message || String(err || '');
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  if (
    msg.includes('requests-from-referer') ||
    msg.includes('API_KEY_HTTP_REFERRER_BLOCKED') ||
    code === 'auth/requests-from-referer-are-blocked'
  ) {
    return `Tu API Key en Google Cloud bloqueó el dominio actual (${origin}). En Google Cloud Console → Credenciales → API Key agrega "${origin}/*" en Sitios web permitidos.`;
  }
  if (code === 'auth/api-key-not-valid' || msg.includes('API key not valid')) {
    return 'La apiKey configurada en src/cliente.config.js no es válida o fue revocada.';
  }
  if (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/admin-restricted-operation' ||
    code === 'auth/configuration-not-found'
  ) {
    return `Activa el inicio de sesión ANÓNIMO en Firebase Console → Proyecto "${state.fbProjectId}" → Authentication → Sign-in method → Anónimo (Habilitar).`;
  }
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    return `Permiso denegado por las Reglas de Firestore en "${state.fbProjectId}". Ve a Firestore Database → Reglas y permite read, write si request.auth != null.`;
  }
  if (msg.includes('Timeout') || msg.includes('Tiempo de espera')) {
    return `Firestore ("${state.fbProjectId}") tardó demasiado en responder. Revisa tu conexión o que Firestore Database esté creado.`;
  }
  return `Error de Firebase (${code || 'red'}): ${msg}`;
};

const checkLegacyProformasPath = async () => {
  if (!state.fbDb || !state.fbUser) return;
  state.fbLegacySourceType = '';
  state.fbLegacySourceLabel = '';
  state.fbLegacyCount = 0;

  if (state.fbAppId !== 'proformatech-enterprise') {
    try {
      const snap = await withTimeout(
        getDocs(getFirestorePathCollection('proformas', 'proformatech-enterprise')),
        5000,
        'Timeout ruta legacy proformas'
      );
      if (snap.size > 0) {
        state.fbLegacySourceType = 'artifact_enterprise';
        state.fbLegacySourceLabel = 'artifacts/proformatech-enterprise/public/data/proformas';
        state.fbLegacyCount = snap.size;
        return;
      }
    } catch (_) {}
  }

  try {
    const rootSnap = await withTimeout(
      getDocs(collection(state.fbDb, 'proformas')),
      5000,
      'Timeout ruta raíz proformas'
    );
    if (rootSnap.size > 0) {
      state.fbLegacySourceType = 'root_proformas';
      state.fbLegacySourceLabel = 'proformas (colección raíz)';
      state.fbLegacyCount = rootSnap.size;
    }
  } catch (_) {}
};

const checkLegacyProductsPath = async () => {
  if (!state.fbDb || !state.fbUser) return;
  state.fbLegacyProductsSourceType = '';
  state.fbLegacyProductsSourceLabel = '';
  state.fbLegacyProductsCount = 0;

  const candidates = [];
  if (state.fbAppId !== 'proformatech-enterprise') {
    candidates.push({
      type: 'artifact_enterprise_products',
      label: 'artifacts/proformatech-enterprise/public/data/products',
      colRef: () => getFirestorePathCollection('products', 'proformatech-enterprise')
    });
  }
  candidates.push({
    type: 'root_products',
    label: 'products (colección raíz)',
    colRef: () => collection(state.fbDb, 'products')
  });

  for (const cand of candidates) {
    try {
      const snap = await withTimeout(getDocs(cand.colRef()), 4000, 'Timeout ruta legacy productos');
      let validCount = 0;
      snap.forEach((docSnap) => {
        const rec = normalizeProductRecord(docSnap.id, docSnap.data());
        if (rec && !rec.deleted) validCount++;
      });
      if (validCount > 0) {
        state.fbLegacyProductsSourceType = cand.type;
        state.fbLegacyProductsSourceLabel = cand.label;
        state.fbLegacyProductsCount = validCount;
        return;
      }
    } catch (_) {}
  }
};

export const migrateLegacyProformas = async () => {
  const ready = await ensureFirebaseReady();
  if (!ready || !state.fbLegacySourceType) return;
  try {
    setCloudStatus('syncing');
    const sourceCol =
      state.fbLegacySourceType === 'root_proformas'
        ? collection(state.fbDb, 'proformas')
        : getFirestorePathCollection('proformas', 'proformatech-enterprise');

    const legacySnap = await withTimeout(getDocs(sourceCol), 10000, 'Timeout leyendo proformas antiguas');
    let moved = 0;
    for (const d of legacySnap.docs) {
      const data = normalizeProformaRecord(d.id, d.data());
      await withTimeout(
        setDoc(getFirestorePathDoc('proformas', d.id), sanitizeForFirestore(data)),
        10000,
        'Timeout migrando proforma'
      );
      moved++;
    }

    state.fbLegacySourceType = '';
    state.fbLegacySourceLabel = '';
    state.fbLegacyCount = 0;
    await fetchProformasOnce(true);
    setCloudStatus('success');
    callbacks.showToast(`Se recuperaron ${moved} proforma(s) a tu BD Proformas actual.`);
  } catch (err) {
    console.error('[ProformaTech DB] Error migrando proformas:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    setCloudStatus('error');
    updateFirebaseDiagnosticUI();
    callbacks.showToast(state.fbLastError);
  }
};

export const migrateLegacyProducts = async () => {
  const ready = await ensureFirebaseReady();
  if (!ready || !state.fbLegacyProductsSourceType) return;
  try {
    setCloudStatus('syncing');
    const sourceCol =
      state.fbLegacyProductsSourceType === 'root_products'
        ? collection(state.fbDb, 'products')
        : getFirestorePathCollection('products', 'proformatech-enterprise');

    const legacySnap = await withTimeout(getDocs(sourceCol), 10000, 'Timeout leyendo productos antiguos');
    let moved = 0;
    for (const d of legacySnap.docs) {
      const prod = normalizeProductRecord(d.id, d.data());
      if (!prod || prod.deleted) continue;
      await withTimeout(
        setDoc(getFirestorePathDoc('products', d.id), sanitizeForFirestore(prod)),
        10000,
        'Timeout migrando producto'
      );
      moved++;
    }

    state.fbLegacyProductsSourceType = '';
    state.fbLegacyProductsSourceLabel = '';
    state.fbLegacyProductsCount = 0;
    await fetchProductsOnce(true);
    setCloudStatus('success');
    callbacks.showToast(`Se recuperaron ${moved} producto(s) a tu Catálogo actual.`);
  } catch (err) {
    console.error('[ProformaTech DB] Error migrando productos:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    setCloudStatus('error');
    updateFirebaseDiagnosticUI();
    callbacks.showToast(state.fbLastError);
  }
};

export const fetchProformasOnce = async (silent = false) => {
  const ready = await ensureFirebaseReady();
  if (!ready) {
    if (!silent) callbacks.showToast(state.fbLastError || 'Sin conexión a Firebase.');
    return false;
  }
  try {
    if (!silent) setCloudStatus('syncing');
    const snap = await withTimeout(
      getDocs(getFirestorePathCollection('proformas')),
      10000,
      'Timeout al consultar proformas en Firestore'
    );

    const list = [];
    snap.forEach((docSnap) => {
      list.push(normalizeProformaRecord(docSnap.id, docSnap.data()));
    });

    state.proformasList = sortProformasList(list);
    state.fbLastError = '';

    if (list.length === 0) {
      await checkLegacyProformasPath();
    } else {
      state.fbLegacySourceType = '';
      state.fbLegacySourceLabel = '';
      state.fbLegacyCount = 0;
    }

    notifyProformasUpdated();
    if (!silent) setCloudStatus('success');
    return true;
  } catch (err) {
    console.error('[ProformaTech DB] Error en fetchProformasOnce:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    updateFirebaseDiagnosticUI();
    setCloudStatus('error');
    if (!silent) callbacks.showToast(state.fbLastError);
    return false;
  }
};

export const fetchProductsOnce = async (silent = false) => {
  const ready = await ensureFirebaseReady();
  if (!ready) {
    if (!silent) callbacks.showToast(state.fbLastError || 'Sin conexión a Firebase.');
    return false;
  }
  try {
    if (!silent) setCloudStatus('syncing');
    const snap = await withTimeout(
      getDocs(getFirestorePathCollection('products')),
      10000,
      'Timeout al consultar productos en Firestore'
    );

    const prods = [];
    snap.forEach((docSnap) => {
      const normalized = normalizeProductRecord(docSnap.id, docSnap.data());
      if (normalized) prods.push(normalized);
    });

    state.rawProductsDocs = prods;
    state.fbLastError = '';

    if (prods.filter((p) => !p.deleted).length === 0) {
      await checkLegacyProductsPath();
    } else {
      state.fbLegacyProductsSourceType = '';
      state.fbLegacyProductsSourceLabel = '';
      state.fbLegacyProductsCount = 0;
    }

    rebuildUnifiedProductCatalog();
    if (!silent) setCloudStatus('success');
    return true;
  } catch (err) {
    console.error('[ProformaTech DB] Error en fetchProductsOnce:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    updateFirebaseDiagnosticUI();
    setCloudStatus('error');
    if (!silent) callbacks.showToast(state.fbLastError);
    return false;
  }
};

export const loadCompanyConfigOnce = async () => {
  if (!state.fbUser || !state.fbDb) return;
  try {
    const snap = await withTimeout(
      getDoc(getFirestorePathDoc('settings', 'company_config')),
      8000,
      'Timeout al leer configuración en Firestore'
    );
    if (snap.exists()) {
      const data = snap.data();
      state.companyConfig = {
        ...structuredClone(DEFAULT_COMPANY_CONFIG),
        ...data,
        customFirebase: {
          ...DEFAULT_COMPANY_CONFIG.customFirebase,
          ...(data.customFirebase || {})
        }
      };
      safeCall(() => callbacks.applyCompanyConfigToUI(false));
    } else {
      await withTimeout(
        setDoc(
          getFirestorePathDoc('settings', 'company_config'),
          sanitizeForFirestore({
            ...state.companyConfig,
            updatedAt: new Date().toISOString()
          })
        ),
        8000,
        'Timeout al crear configuración inicial en Firestore'
      );
      safeCall(() => callbacks.applyCompanyConfigToUI(false));
    }
  } catch (err) {
    console.error('[ProformaTech DB] Error leyendo configuración:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    updateFirebaseDiagnosticUI();
    safeCall(() => callbacks.applyCompanyConfigToUI(false));
  }
};

export const startRealtimeSyncListeners = () => {
  if (!state.fbUser || !state.fbDb) return;
  clearFirestoreListeners();

  // 1. Configuración de Empresa
  const unsubSettings = onSnapshot(
    getFirestorePathDoc('settings', 'company_config'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        state.companyConfig = {
          ...structuredClone(DEFAULT_COMPANY_CONFIG),
          ...data,
          customFirebase: {
            ...DEFAULT_COMPANY_CONFIG.customFirebase,
            ...(data.customFirebase || {})
          }
        };
        state.fbLastError = '';
        updateFirebaseDiagnosticUI();
        safeCall(() => callbacks.applyCompanyConfigToUI(true));
      }
    },
    (err) => {
      console.error('[ProformaTech DB] Error listener configuración:', err);
      state.fbLastError = formatFirebaseErrorEs(err);
      updateFirebaseDiagnosticUI();
    }
  );

  // 2. Proformas en tiempo real (alimenta BD Proformas, Contratos, Clientes, Catálogo y Dashboard)
  const unsubProformas = onSnapshot(
    getFirestorePathCollection('proformas'),
    (snapshot) => {
      const list = [];
      snapshot.forEach((docSnap) => {
        list.push(normalizeProformaRecord(docSnap.id, docSnap.data()));
      });

      state.proformasList = sortProformasList(list);
      state.fbLastError = '';
      setCloudStatus('success');
      notifyProformasUpdated();
    },
    (err) => {
      console.error('[ProformaTech DB] Error listener proformas:', err);
      state.fbLastError = formatFirebaseErrorEs(err);
      updateFirebaseDiagnosticUI();
      setCloudStatus('error');
    }
  );

  // 3. Catálogo de Productos en tiempo real
  const unsubProducts = onSnapshot(
    getFirestorePathCollection('products'),
    (snapshot) => {
      const prods = [];
      snapshot.forEach((docSnap) => {
        const normalized = normalizeProductRecord(docSnap.id, docSnap.data());
        if (normalized) prods.push(normalized);
      });
      state.rawProductsDocs = prods;
      rebuildUnifiedProductCatalog();
    },
    (err) => {
      console.error('[ProformaTech DB] Error listener productos:', err);
      state.fbLastError = formatFirebaseErrorEs(err);
      updateFirebaseDiagnosticUI();
    }
  );

  state.fbUnsubscribers.push(unsubSettings, unsubProformas, unsubProducts);
};

export const initFirebaseEngine = async (overrideConfig = null) => {
  if (initPromiseInFlight && !overrideConfig) {
    return initPromiseInFlight;
  }

  const runInit = async () => {
    try {
      setCloudStatus('syncing');
      state.fbLastError = '';
      clearFirestoreListeners();

      const configObj = overrideConfig || EMBEDDED_FIREBASE_CONFIG;
      if (!configObj || !configObj.apiKey || !configObj.projectId) {
        state.fbLastError = 'Faltan credenciales de Firebase (apiKey o projectId) en src/cliente.config.js.';
        setCloudStatus('error');
        updateFirebaseDiagnosticUI();
        return false;
      }

      state.fbProjectId = configObj.projectId || 'firebase-project';
      state.fbAppId = configObj.projectId || 'proformatech-enterprise';

      if (state.fbApp) {
        try {
          await deleteApp(state.fbApp);
        } catch (_) {}
        state.fbApp = null;
      }

      const appInstanceName = 'pf_app_' + Date.now();
      state.fbApp = initializeApp(configObj, appInstanceName);
      state.fbAuth = getAuth(state.fbApp);

      try {
        state.fbDb = initializeFirestore(state.fbApp, {
          experimentalAutoDetectLongPolling: true,
          useFetchStreams: false
        });
      } catch (_) {
        state.fbDb = getFirestore(state.fbApp);
      }

      const txt = document.getElementById('preloaderText');
      if (txt) txt.innerText = `Autenticando en ${state.fbProjectId}...`;

      const cred = await withTimeout(
        signInAnonymously(state.fbAuth),
        10000,
        'Timeout de autenticación anónima'
      );
      state.fbUser = cred.user;

      if (txt) txt.innerText = `Sincronizando datos de ${state.fbProjectId}...`;

      startRealtimeSyncListeners();
      await Promise.allSettled([
        loadCompanyConfigOnce(),
        fetchProformasOnce(true),
        fetchProductsOnce(true)
      ]);
      updateFirebaseDiagnosticUI();
      setCloudStatus(state.fbLastError ? 'error' : 'success');
      return !state.fbLastError;
    } catch (err) {
      console.error('[ProformaTech DB] Error inicializando Firebase:', err);
      state.fbLastError = formatFirebaseErrorEs(err);
      setCloudStatus('error');
      updateFirebaseDiagnosticUI();
      return false;
    }
  };

  initPromiseInFlight = runInit().finally(() => {
    initPromiseInFlight = null;
  });
  return initPromiseInFlight;
};

export const ensureFirebaseReady = async () => {
  if (state.fbUser && state.fbDb) return true;
  return initFirebaseEngine();
};

export const saveCompanyConfigDoc = async (configObj) => {
  const ready = await ensureFirebaseReady();
  if (!ready) throw new Error(state.fbLastError || 'Sin conexión a Firebase');
  await withTimeout(
    setDoc(getFirestorePathDoc('settings', 'company_config'), sanitizeForFirestore(configObj)),
    10000,
    'Timeout al guardar configuración'
  );
};

export const saveProformaDoc = async (docId, dataObj) => {
  const ready = await ensureFirebaseReady();
  if (!ready) throw new Error(state.fbLastError || 'Sin conexión a Firebase');
  const cleanPayload = sanitizeForFirestore(dataObj);
  await withTimeout(
    setDoc(getFirestorePathDoc('proformas', docId), cleanPayload),
    12000,
    'Timeout al escribir la proforma en Firestore.'
  );
  upsertProformaInLocalState(cleanPayload);
};

export const updateProformaStatusDoc = async (docId, newStatus) => {
  const ready = await ensureFirebaseReady();
  if (!ready) throw new Error(state.fbLastError || 'Sin conexión a Firebase');
  const updatedAt = new Date().toISOString();
  await withTimeout(
    updateDoc(getFirestorePathDoc('proformas', docId), { status: newStatus, updatedAt }),
    10000,
    'Timeout al actualizar estado en Firestore'
  );
  const existing = state.proformasList.find((p) => p.id === docId);
  if (existing) {
    upsertProformaInLocalState({ ...existing, status: newStatus, updatedAt });
  }
};

export const saveProformaImages = async (proformaId, imagesArray = []) => {
  if (!state.fbUser || !state.fbDb || !proformaId) return;
  const imgsCol = getProformaImagesCollection(proformaId);

  const existingSnap = await withTimeout(getDocs(imgsCol), 10000, 'Timeout leyendo fotos');
  const validList = Array.isArray(imagesArray) ? imagesArray.filter(Boolean) : [];
  const keepIds = new Set(validList.map((_, idx) => `img_${idx}`));

  for (let i = 0; i < validList.length; i++) {
    await withTimeout(
      setDoc(doc(imgsCol, `img_${i}`), {
        index: i,
        dataUrl: validList[i],
        updatedAt: new Date().toISOString()
      }),
      12000,
      `Timeout subiendo imagen ${i + 1}`
    );
  }

  for (const oldDoc of existingSnap.docs) {
    if (!keepIds.has(oldDoc.id)) {
      await deleteDoc(oldDoc.ref);
    }
  }
};

export const loadProformaImages = async (proformaId) => {
  if (!state.fbUser || !state.fbDb || !proformaId) return [];
  try {
    const snap = await withTimeout(
      getDocs(getProformaImagesCollection(proformaId)),
      10000,
      'Timeout cargando fotos'
    );
    const rows = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (d && d.dataUrl) {
        rows.push({ index: Number(d.index) || 0, dataUrl: d.dataUrl });
      }
    });
    rows.sort((a, b) => a.index - b.index);
    return rows.map((r) => r.dataUrl);
  } catch (err) {
    console.error('[ProformaTech DB] Error cargando fotos:', err);
    return [];
  }
};

export const deleteProformaDoc = async (docId) => {
  const ready = await ensureFirebaseReady();
  if (!ready) throw new Error(state.fbLastError || 'Sin conexión a Firebase');
  try {
    const imgsSnap = await getDocs(getProformaImagesCollection(docId));
    for (const imgDoc of imgsSnap.docs) {
      await deleteDoc(imgDoc.ref);
    }
  } catch (err) {
    console.warn('[ProformaTech DB] Aviso limpiando fotos asociadas:', err);
  }
  await withTimeout(
    deleteDoc(getFirestorePathDoc('proformas', docId)),
    10000,
    'Timeout al eliminar proforma'
  );
  removeProformaFromLocalState(docId);
};

export const saveCatalogProductDoc = async (prodId, dataObj) => {
  const ready = await ensureFirebaseReady();
  if (!ready) throw new Error(state.fbLastError || 'Sin conexión a Firebase');
  const cleanPayload = sanitizeForFirestore({ ...dataObj, id: prodId, deleted: false });
  await withTimeout(
    setDoc(getFirestorePathDoc('products', prodId), cleanPayload),
    10000,
    'Timeout al guardar producto'
  );
  upsertProductInLocalState(cleanPayload);
};

// Elimina un producto del Catálogo (si aún aparece en proformas viejas, lo oculta en BD)
export const deleteCatalogProductDoc = async (prodId, prodDesc = '') => {
  const ready = await ensureFirebaseReady();
  if (!ready) throw new Error(state.fbLastError || 'Sin conexión a Firebase');

  const upperDesc = String(prodDesc || '').trim().toUpperCase();
  const existsInProformas =
    Boolean(upperDesc) &&
    state.proformasList.some((pf) =>
      (pf.items || []).some((it) => String(it?.desc || '').trim().toUpperCase() === upperDesc)
    );

  if (existsInProformas) {
    const tombstoneId = prodId && !String(prodId).startsWith('BD_') ? prodId : `DEL_${makeDerivedProductId(upperDesc)}`;
    const payload = sanitizeForFirestore({
      id: tombstoneId,
      desc: upperDesc,
      cost: 0,
      price: 0,
      deleted: true,
      updatedAt: new Date().toISOString()
    });
    await withTimeout(
      setDoc(getFirestorePathDoc('products', tombstoneId), payload),
      10000,
      'Timeout al ocultar producto del catálogo'
    );
    upsertProductInLocalState(payload);
    return;
  }

  if (prodId && !String(prodId).startsWith('BD_')) {
    await withTimeout(
      deleteDoc(getFirestorePathDoc('products', prodId)),
      10000,
      'Timeout al eliminar producto'
    );
    removeProductFromLocalState(prodId);
  }
};

export const testFirebaseWriteRead = async () => {
  try {
    setCloudStatus('syncing');
    const ready = await ensureFirebaseReady();
    if (!ready) {
      callbacks.showToast(state.fbLastError || 'No se pudo conectar con Firebase.');
      return false;
    }
    const probeRef = getFirestorePathDoc('diagnostics', 'healthcheck_probe');
    await withTimeout(
      setDoc(probeRef, { ok: true, uid: state.fbUser.uid, checkedAt: new Date().toISOString() }),
      8000,
      'Timeout escribiendo prueba en Firestore'
    );
    await withTimeout(getDoc(probeRef), 8000, 'Timeout leyendo prueba en Firestore');
    await withTimeout(deleteDoc(probeRef), 8000, 'Timeout limpiando prueba en Firestore');

    state.fbLastError = '';
    await Promise.allSettled([fetchProformasOnce(true), fetchProductsOnce(true)]);
    setCloudStatus('success');
    updateFirebaseDiagnosticUI();
    callbacks.showToast(
      `Conexión OK en "${state.fbProjectId}" (${state.proformasList.length} proformas, ${state.productCatalog.length} productos).`
    );
    return true;
  } catch (err) {
    console.error('[ProformaTech DB] Falló prueba de BD:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    setCloudStatus('error');
    updateFirebaseDiagnosticUI();
    callbacks.showToast(state.fbLastError);
    return false;
  }
};

export const retryFirebaseConnection = async () => {
  callbacks.showToast(`Reintentando conexión con ${state.fbProjectId}...`);
  const ok = await initFirebaseEngine();
  if (ok) {
    callbacks.showToast(
      `Conectado a ${state.fbProjectId} (${state.proformasList.length} proformas, ${state.productCatalog.length} productos).`
    );
  } else {
    callbacks.showToast(state.fbLastError || 'Sin conexión. Revisa el aviso amarillo.');
  }
};

export const copyRecommendedRules = async () => {
  const rulesText = `rules_version = '2';\nservice cloud.firestore {\n  match /databases/{database}/documents {\n    match /artifacts/{appId}/public/data/{document=**} {\n      allow read, write: if request.auth != null;\n    }\n  }\n}`;
  try {
    await navigator.clipboard.writeText(rulesText);
    callbacks.showToast('Reglas de Firestore copiadas al portapapeles.');
  } catch (_) {
    const ta = document.createElement('textarea');
    ta.value = rulesText;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      callbacks.showToast('Reglas de Firestore copiadas al portapapeles.');
    } catch (__) {
      callbacks.showToast('No se pudo copiar automáticamente.');
    }
    document.body.removeChild(ta);
  }
};
