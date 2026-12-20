import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  collection,
  onSnapshot
} from 'firebase/firestore';

import { EMBEDDED_FIREBASE_CONFIG } from '../config/firebaseConfig.js';
import { DEFAULT_COMPANY_CONFIG, withTimeout } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';

export const getFirestorePathCollection = (collectionName) =>
  collection(state.fbDb, 'artifacts', state.fbAppId, 'public', 'data', collectionName);

export const getFirestorePathDoc = (collectionName, docId) =>
  doc(state.fbDb, 'artifacts', state.fbAppId, 'public', 'data', collectionName, docId);

const getProformaImagesCollection = (proformaId) =>
  collection(state.fbDb, 'artifacts', state.fbAppId, 'public', 'data', 'proformas', proformaId, 'images');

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
      callbacks.refreshIcons();
    }, 2600);
  } else if (status === 'error') {
    ind.innerHTML = `<i data-lucide="cloud-off" class="w-3 h-3 text-red-500"></i> <span class="text-[10px] text-red-600 font-bold uppercase">Sin Conexión</span>`;
    if (badge) {
      badge.className = 'text-[10px] font-mono font-bold px-2.5 py-1 rounded-full bg-rose-50 text-rose-700 border border-rose-200';
      badge.innerText = 'Error de Conexión';
    }
  }
  callbacks.refreshIcons();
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
  callbacks.refreshIcons();
};

export const formatFirebaseErrorEs = (err) => {
  const code = err?.code || '';
  const msg = err?.message || String(err || '');
  if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation' || code === 'auth/configuration-not-found') {
    return `Activa el inicio de sesión ANÓNIMO en Firebase Console → Proyecto "${state.fbProjectId}" → Authentication → Sign-in method → Anónimo (Habilitar).`;
  }
  if (code === 'permission-denied' || msg.includes('Missing or insufficient permissions')) {
    return `Permiso denegado por las Reglas de Firestore en "${state.fbProjectId}". Copia las reglas recomendadas abajo y pégalas en Firestore Database → Reglas.`;
  }
  if (msg.includes('Timeout') || msg.includes('Tiempo de espera')) {
    return `La base de datos Firestore de "${state.fbProjectId}" tardó demasiado en responder. Verifica que ya hayas creado la base de datos en Firebase Console → Firestore Database.`;
  }
  return `Error de Firebase (${code || 'red'}): ${msg}`;
};

export const computeNextProfNumber = () => {
  let maxN = 0;
  state.proformasList.forEach((p) => {
    const m = String(p.profNumber || '').match(/(\d+)$/);
    if (m && parseInt(m[1], 10) > maxN) maxN = parseInt(m[1], 10);
  });
  return String(maxN + 1).padStart(4, '0');
};

export const loadCompanyConfigOnce = async () => {
  if (!state.fbUser || !state.fbDb) return;
  try {
    const snap = await withTimeout(
      getDoc(getFirestorePathDoc('settings', 'company_config')),
      5000,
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
      callbacks.applyCompanyConfigToUI(false);
    } else {
      await withTimeout(
        setDoc(getFirestorePathDoc('settings', 'company_config'), {
          ...state.companyConfig,
          updatedAt: new Date().toISOString()
        }),
        5000,
        'Timeout al crear configuración inicial en Firestore'
      );
      callbacks.applyCompanyConfigToUI(false);
    }
  } catch (err) {
    console.error('Error leyendo configuración de empresa:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    updateFirebaseDiagnosticUI();
    callbacks.applyCompanyConfigToUI(false);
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
        callbacks.applyCompanyConfigToUI(true);
      }
    },
    (err) => {
      console.error('Error en suscripción de configuración:', err);
      state.fbLastError = formatFirebaseErrorEs(err);
      updateFirebaseDiagnosticUI();
    }
  );

  // 2. Proformas
  const unsubProformas = onSnapshot(
    getFirestorePathCollection('proformas'),
    (snapshot) => {
      const list = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        let parsedItems = d.items;
        if (typeof parsedItems === 'string') {
          try {
            parsedItems = JSON.parse(parsedItems);
          } catch (_) {
            parsedItems = [];
          }
        }
        list.push({
          ...d,
          id: docSnap.id,
          items: Array.isArray(parsedItems) ? parsedItems : []
        });
      });

      state.proformasList = list.sort((a, b) => {
        const diff = new Date(b.date || 0) - new Date(a.date || 0);
        if (diff !== 0) return diff;
        return String(b.profNumber || '').localeCompare(String(a.profNumber || ''));
      });

      const inputProf = document.getElementById('f_profNumber');
      if (
        inputProf &&
        (!inputProf.value ||
          inputProf.value === '...' ||
          (!state.currentEditId && !state.draftRestored && inputProf.dataset.autoAssigned === '1'))
      ) {
        inputProf.value = computeNextProfNumber();
        inputProf.dataset.autoAssigned = '1';
      }

      callbacks.renderHistoryTable();
      callbacks.updateClientDatalists();
      callbacks.renderContractTable();
      callbacks.updatePreview();
    },
    (err) => {
      console.error('Error en suscripción de proformas:', err);
      state.fbLastError = formatFirebaseErrorEs(err);
      updateFirebaseDiagnosticUI();
      setCloudStatus('error');
    }
  );

  // 3. Catálogo de Productos
  const unsubProducts = onSnapshot(
    getFirestorePathCollection('products'),
    (snapshot) => {
      const prods = [];
      snapshot.forEach((docSnap) => {
        const d = docSnap.data();
        prods.push({
          id: docSnap.id,
          desc: (d.desc || '').toUpperCase(),
          cost: parseFloat(d.cost) || 0,
          price: parseFloat(d.price) || 0
        });
      });
      state.productCatalog = prods.sort((a, b) => a.desc.localeCompare(b.desc));
      callbacks.renderCatalogTable();
      callbacks.updateDatalist();
    },
    (err) => {
      console.error('Error en suscripción de productos:', err);
    }
  );

  state.fbUnsubscribers.push(unsubSettings, unsubProformas, unsubProducts);
};

export const initFirebaseEngine = async (overrideConfig = null) => {
  try {
    setCloudStatus('syncing');
    state.fbLastError = '';
    clearFirestoreListeners();

    const configObj = overrideConfig || EMBEDDED_FIREBASE_CONFIG;
    if (!configObj || !configObj.apiKey) {
      state.fbLastError = 'No hay credenciales de Firebase configuradas.';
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
      6000,
      'Timeout de autenticación anónima'
    );
    state.fbUser = cred.user;

    if (txt) txt.innerText = `Sincronizando datos de ${state.fbProjectId}...`;

    await loadCompanyConfigOnce();
    startRealtimeSyncListeners();
    updateFirebaseDiagnosticUI();
    setCloudStatus('success');
    return true;
  } catch (err) {
    console.error('Error al inicializar Firebase:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    setCloudStatus('error');
    updateFirebaseDiagnosticUI();
    return false;
  }
};

export const saveCompanyConfigDoc = async (configObj) => {
  if (!state.fbUser || !state.fbDb) return;
  await setDoc(getFirestorePathDoc('settings', 'company_config'), configObj);
};

export const saveProformaDoc = async (docId, dataObj) => {
  if (!state.fbUser || !state.fbDb) throw new Error('Sin conexión a Firebase');
  await setDoc(getFirestorePathDoc('proformas', docId), dataObj);
};

// Guarda cada imagen anexa en su propio documento dentro de la subcolección "images"
export const saveProformaImages = async (proformaId, imagesArray = []) => {
  if (!state.fbUser || !state.fbDb || !proformaId) return;
  const imgsCol = getProformaImagesCollection(proformaId);

  const existingSnap = await getDocs(imgsCol);
  const validList = Array.isArray(imagesArray) ? imagesArray.filter(Boolean) : [];
  const keepIds = new Set(validList.map((_, idx) => `img_${idx}`));

  for (let i = 0; i < validList.length; i++) {
    await setDoc(doc(imgsCol, `img_${i}`), {
      index: i,
      dataUrl: validList[i],
      updatedAt: new Date().toISOString()
    });
  }

  // Elimina fotos anteriores si el usuario las quitó antes de guardar
  for (const oldDoc of existingSnap.docs) {
    if (!keepIds.has(oldDoc.id)) {
      await deleteDoc(oldDoc.ref);
    }
  }
};

// Descarga las imágenes anexas solo cuando se carga esa proforma específica
export const loadProformaImages = async (proformaId) => {
  if (!state.fbUser || !state.fbDb || !proformaId) return [];
  try {
    const snap = await getDocs(getProformaImagesCollection(proformaId));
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
    console.error('Error cargando fotos de la proforma:', err);
    return [];
  }
};

export const deleteProformaDoc = async (docId) => {
  if (!state.fbUser || !state.fbDb) throw new Error('Sin conexión a Firebase');
  // Limpia primero las fotos asociadas para no desperdiciar espacio en Firestore
  try {
    const imgsSnap = await getDocs(getProformaImagesCollection(docId));
    for (const imgDoc of imgsSnap.docs) {
      await deleteDoc(imgDoc.ref);
    }
  } catch (err) {
    console.warn('No se pudieron limpiar fotos asociadas:', err);
  }
  await deleteDoc(getFirestorePathDoc('proformas', docId));
};

export const saveCatalogProductDoc = async (prodId, dataObj) => {
  if (!state.fbUser || !state.fbDb) throw new Error('Sin conexión a Firebase');
  await setDoc(getFirestorePathDoc('products', prodId), dataObj);
};

export const deleteCatalogProductDoc = async (prodId) => {
  if (!state.fbUser || !state.fbDb) throw new Error('Sin conexión a Firebase');
  await deleteDoc(getFirestorePathDoc('products', prodId));
};

export const retryFirebaseConnection = async () => {
  callbacks.showToast(`Reintentando conexión con ${state.fbProjectId}...`);
  const ok = await initFirebaseEngine();
  if (ok) {
    callbacks.showToast(`¡Conectado correctamente a ${state.fbProjectId}!`);
  } else {
    callbacks.showToast('Aún sin conexión. Revisa el aviso de diagnóstico.');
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