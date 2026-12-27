import { EMBEDDED_FIREBASE_CONFIG, IS_DEV_MODE } from '../config/firebaseConfig.js';
import { DEFAULT_COMPANY_CONFIG, DEFAULT_PASS_B64, normalizeImgurUrl } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import {
  initFirebaseEngine,
  saveCompanyConfigDoc,
  setCloudStatus,
  updateFirebaseDiagnosticUI
} from '../services/firebaseService.js';
import { applyCompanyConfigToUI, renderConfigAssetPreview } from './assetsManager.js';
import { askConfirm } from '../ui/notifications.js';

// Oculta las claves y botones técnicos de Firebase cuando modoDesarrollador es false
const applyDevModeVisibility = () => {
  const tabBtn = document.getElementById('tabBtn_firebase');
  if (tabBtn) {
    tabBtn.innerHTML = IS_DEV_MODE
      ? '<i data-lucide="flame" class="w-4 h-4"></i> 5. Seguridad & Firebase'
      : '<i data-lucide="shield-check" class="w-4 h-4"></i> 5. Seguridad & Respaldos';
  }

  const darkInfoBox = document.getElementById('fbInfoProjectId')?.closest('.bg-slate-900');
  const credGrid = document.getElementById('fb_apiKey')?.closest('.grid');
  const credHeader = credGrid?.previousElementSibling;
  const connectBtn = document.querySelector('button[onclick="window.connectCustomFirebase()"]');
  const copyBtn = document.querySelector('button[onclick="window.copyEmbeddedFirebaseSnippet()"]');

  [darkInfoBox, credGrid, credHeader, connectBtn, copyBtn].forEach((el) => {
    if (!el) return;
    if (IS_DEV_MODE) {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
};

export const switchSettingsTab = (tabName) => {
  document.querySelectorAll('.cfg-tab-panel').forEach((el) => el.classList.add('hidden'));
  document.querySelectorAll('.cfg-tab-btn').forEach((btn) => {
    btn.classList.remove('cfg-tab-active');
    btn.classList.add('text-slate-600', 'hover:bg-slate-200/60');
  });
  const panel = document.getElementById(`tabPanel_${tabName}`);
  const btn = document.getElementById(`tabBtn_${tabName}`);
  if (panel) panel.classList.remove('hidden');
  if (btn) {
    btn.classList.add('cfg-tab-active');
    btn.classList.remove('text-slate-600', 'hover:bg-slate-200/60');
  }
  callbacks.refreshIcons();
};

export const openSettingsModal = (initialTab = 'brand') => {
  const c = state.companyConfig;
  const setVal = (id, v) => {
    const el = document.getElementById(id);
    if (el) el.value = v ?? '';
  };

  setVal('set_appName', c.appName);
  setVal('set_appSubtitle', c.appSubtitle);
  setVal('set_companyName', c.companyName);
  setVal('set_companyRuc', c.companyRuc);
  setVal('set_companyAddress', c.companyAddress);
  setVal('set_companyPhone', c.companyPhone);
  setVal('set_companyEmail', c.companyEmail);
  setVal('set_footerThankYou', c.footerThankYou);
  setVal('set_profPrefix', c.profPrefix);
  setVal('set_currencySymbol', c.currencySymbol);
  setVal('set_currencyName', c.currencyName);
  setVal('set_waCountryCode', c.waCountryCode);
  setVal('set_primaryColor', c.primaryColor || '#1e3a8a');
  setVal('set_accentColor', c.accentColor || '#0284c7');
  setVal('set_darkColor', c.darkColor || '#090d16');

  state.draftCompanyAssets = {
    logoData: c.logoData || '',
    bgData: c.bgData || '',
    sigData: c.sigData || ''
  };
  setVal('set_logoUrl', c.logoData?.startsWith('data:') ? '(Imagen optimizada cargada)' : c.logoData || '');
  setVal('set_bgUrl', c.bgData?.startsWith('data:') ? '(Imagen optimizada cargada)' : c.bgData || '');
  setVal('set_sigUrl', c.sigData?.startsWith('data:') ? '(Imagen optimizada cargada)' : c.sigData || '');
  renderConfigAssetPreview('logoData');
  renderConfigAssetPreview('bgData');
  renderConfigAssetPreview('sigData');
  /* FAVICON_SETTINGS_OPEN */
  state.draftCompanyAssets.faviconData = c.faviconData || '';
  setVal('set_faviconUrl', c.faviconData?.startsWith('data:') ? '(Favicon optimizado cargado)' : c.faviconData || '');
  renderConfigAssetPreview('faviconData');

  setVal('set_bankHolder', c.bankHolder);
  setVal('set_bankLine1', c.bankLine1);
  setVal('set_bankLine2', c.bankLine2);
  setVal('set_walletLabel', c.walletLabel);
  setVal('set_walletDefaultNumber', c.walletDefaultNumber);
  setVal('set_taxName', c.taxName);
  setVal('set_taxRate', c.taxRate);
  setVal('set_taxExemptLabel', c.taxExemptLabel);
  setVal('set_defaultGarantia', c.defaultGarantia);
  setVal('set_defaultEntrega', c.defaultEntrega);
  setVal('set_defaultValidez', c.defaultValidez);

  setVal('set_repName', c.repName);
  setVal('set_repDoc', c.repDoc);
  setVal('set_repRole', c.repRole);
  setVal('set_legalCity', c.legalCity);
  setVal('set_contractTitle', c.contractTitle);
  setVal('set_defaultAdvancePct', c.defaultAdvancePct ?? 50);
  setVal('set_contractExtraClause', c.contractExtraClause);

  setVal('set_newPassword', '');
  const reqPassEl = document.getElementById('set_requirePassword');
  if (reqPassEl) reqPassEl.checked = c.requirePassword !== false;

  const cf = c.customFirebase || {};
  setVal('fb_apiKey', cf.apiKey || EMBEDDED_FIREBASE_CONFIG.apiKey || '');
  setVal('fb_authDomain', cf.authDomain || EMBEDDED_FIREBASE_CONFIG.authDomain || '');
  setVal('fb_projectId', cf.projectId || EMBEDDED_FIREBASE_CONFIG.projectId || '');
  setVal('fb_storageBucket', cf.storageBucket || EMBEDDED_FIREBASE_CONFIG.storageBucket || '');
  setVal('fb_messagingSenderId', cf.messagingSenderId || EMBEDDED_FIREBASE_CONFIG.messagingSenderId || '');
  setVal('fb_appId', cf.appId || EMBEDDED_FIREBASE_CONFIG.appId || '');

  applyDevModeVisibility();
  updateFirebaseDiagnosticUI();
  switchSettingsTab(initialTab);
  document.getElementById('settingsModal')?.classList.remove('hidden');
  callbacks.refreshIcons();
};

export const closeSettingsModal = () => {
  document.getElementById('settingsModal')?.classList.add('hidden');
};

export const saveCompanySettings = async (btn) => {
  const getVal = (id, fallback = '') => (document.getElementById(id)?.value ?? fallback).trim();
  const newPassRaw = document.getElementById('set_newPassword')?.value || '';
  let passwordB64 = state.companyConfig.accessPasswordB64 || DEFAULT_PASS_B64;
  if (newPassRaw.trim() !== '') {
    try {
      passwordB64 = btoa(newPassRaw);
    } catch (_) {
      callbacks.showToast('La contraseña contiene caracteres no compatibles.');
      return;
    }
  }

  const updatedConfig = {
    ...state.companyConfig,
    appName: getVal('set_appName', 'PROFORMATECH').toUpperCase(),
    appSubtitle: getVal('set_appSubtitle', 'PLATAFORMA EMPRESARIAL CLOUD').toUpperCase(),
    companyName: getVal('set_companyName', 'TU EMPRESA S.A.C.').toUpperCase(),
    companyRuc: getVal('set_companyRuc', '20000000001'),
    companyAddress: getVal('set_companyAddress', '').toUpperCase(),
    companyPhone: getVal('set_companyPhone', ''),
    companyEmail: getVal('set_companyEmail', '').toUpperCase(),
    footerThankYou: getVal('set_footerThankYou', '¡Gracias por su preferencia y confianza comercial!'),
    profPrefix: getVal('set_profPrefix', 'PF-'),
    currencySymbol: getVal('set_currencySymbol', 'S/'),
    currencyName: getVal('set_currencyName', 'Soles'),
    waCountryCode: getVal('set_waCountryCode', '51').replace(/\D/g, '') || '51',
    primaryColor: getVal('set_primaryColor', '#1e3a8a'),
    accentColor: getVal('set_accentColor', '#0284c7'),
    darkColor: getVal('set_darkColor', '#090d16'),
    logoData: normalizeImgurUrl(state.draftCompanyAssets.logoData || ''),
    bgData: normalizeImgurUrl(state.draftCompanyAssets.bgData || ''),
    sigData: normalizeImgurUrl(state.draftCompanyAssets.sigData || ''),
    /* FAVICON_SETTINGS_SAVE */
    faviconData: normalizeImgurUrl(state.draftCompanyAssets.faviconData || ''),
    bankHolder: getVal('set_bankHolder', '').toUpperCase(),
    bankLine1: getVal('set_bankLine1', '').toUpperCase(),
    bankLine2: getVal('set_bankLine2', '').toUpperCase(),
    walletLabel: getVal('set_walletLabel', 'YAPE').toUpperCase(),
    walletDefaultNumber: getVal('set_walletDefaultNumber', ''),
    taxName: getVal('set_taxName', 'I.G.V.').toUpperCase(),
    taxRate: Math.max(0, Math.min(50, parseFloat(document.getElementById('set_taxRate')?.value) || 18)),
    taxExemptLabel: getVal('set_taxExemptLabel', 'EXONERADO (0%)').toUpperCase(),
    defaultGarantia: getVal('set_defaultGarantia', '').toUpperCase(),
    defaultEntrega: getVal('set_defaultEntrega', '').toUpperCase(),
    defaultValidez: getVal('set_defaultValidez', '').toUpperCase(),
    repName: getVal('set_repName', '').toUpperCase(),
    repDoc: getVal('set_repDoc', ''),
    repRole: getVal('set_repRole', 'Gerente General'),
    legalCity: getVal('set_legalCity', 'Lima'),
    contractTitle: getVal('set_contractTitle', 'CONTRATO DE COMPRAVENTA Y PRESTACIÓN DE SERVICIOS').toUpperCase(),
    defaultAdvancePct: Math.max(
      0,
      Math.min(100, parseFloat(document.getElementById('set_defaultAdvancePct')?.value) || 50)
    ),
    contractExtraClause: getVal('set_contractExtraClause', ''),
    accessPasswordB64: passwordB64,
    requirePassword: !!document.getElementById('set_requirePassword')?.checked,
    customFirebase: IS_DEV_MODE
      ? {
          apiKey: getVal('fb_apiKey', ''),
          authDomain: getVal('fb_authDomain', ''),
          projectId: getVal('fb_projectId', ''),
          storageBucket: getVal('fb_storageBucket', ''),
          messagingSenderId: getVal('fb_messagingSenderId', ''),
          appId: getVal('fb_appId', '')
        }
      : state.companyConfig.customFirebase,
    updatedAt: new Date().toISOString()
  };

  const approxBytes = new Blob([JSON.stringify(updatedConfig)]).size;
  if (approxBytes > 920000) {
    callbacks.showToast('Las imágenes cargadas superan el límite de 1MB. Usa imágenes más ligeras o URLs.');
    return;
  }

  const origHtml = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Guardando...';
    btn.disabled = true;
    callbacks.refreshIcons();
  }

  try {
    state.companyConfig = updatedConfig;
    if (state.fbUser && state.fbDb) {
      setCloudStatus('syncing');
      await saveCompanyConfigDoc(updatedConfig);
      setCloudStatus('success');
    }
    applyCompanyConfigToUI(true);
    callbacks.renderContractTable();
    closeSettingsModal();
    callbacks.showToast('Configuración empresarial guardada en Firebase.');
  } catch (err) {
    console.error('Error guardando configuración:', err);
    setCloudStatus('error');
    callbacks.showToast('Error al guardar en Firebase. Revisa el tamaño de las imágenes o conexión.');
  } finally {
    if (btn) {
      btn.innerHTML = origHtml;
      btn.disabled = false;
      callbacks.refreshIcons();
    }
  }
};

export const resetCompanyConfigDefaults = () => {
  askConfirm(
    'Restablecer Configuración',
    '¿Deseas restaurar los datos de marca, colores y textos a los valores neutros de fábrica? (Tus proformas y catálogo no se eliminarán)',
    async () => {
      state.companyConfig = structuredClone(DEFAULT_COMPANY_CONFIG);
      if (state.fbUser && state.fbDb) {
        await saveCompanyConfigDoc({
          ...state.companyConfig,
          updatedAt: new Date().toISOString()
        });
      }
      applyCompanyConfigToUI(true);
      closeSettingsModal();
      callbacks.showToast('Configuración restablecida a valores de fábrica.');
    }
  );
};

export const connectCustomFirebase = async () => {
  const cfg = {
    apiKey: document.getElementById('fb_apiKey')?.value.trim(),
    authDomain: document.getElementById('fb_authDomain')?.value.trim(),
    projectId: document.getElementById('fb_projectId')?.value.trim(),
    storageBucket: document.getElementById('fb_storageBucket')?.value.trim(),
    messagingSenderId: document.getElementById('fb_messagingSenderId')?.value.trim(),
    appId: document.getElementById('fb_appId')?.value.trim()
  };
  if (!cfg.apiKey || !cfg.projectId || !cfg.appId) {
    callbacks.showToast('Completa al menos apiKey, projectId y appId del proyecto Firebase.');
    return;
  }
  callbacks.showToast('Conectando con el proyecto Firebase personalizado...');
  const ok = await initFirebaseEngine(cfg);
  if (ok) {
    callbacks.showToast('¡Conectado correctamente al proyecto Firebase personalizado!');
  } else {
    callbacks.showToast('No se pudo conectar. Revisa el diagnóstico amarillo en esta pestaña.');
  }
};

export const copyEmbeddedFirebaseSnippet = async () => {
  const cfg = {
    apiKey: document.getElementById('fb_apiKey')?.value.trim() || EMBEDDED_FIREBASE_CONFIG.apiKey,
    authDomain: document.getElementById('fb_authDomain')?.value.trim() || EMBEDDED_FIREBASE_CONFIG.authDomain,
    projectId: document.getElementById('fb_projectId')?.value.trim() || EMBEDDED_FIREBASE_CONFIG.projectId,
    storageBucket: document.getElementById('fb_storageBucket')?.value.trim() || EMBEDDED_FIREBASE_CONFIG.storageBucket,
    messagingSenderId:
      document.getElementById('fb_messagingSenderId')?.value.trim() || EMBEDDED_FIREBASE_CONFIG.messagingSenderId,
    appId: document.getElementById('fb_appId')?.value.trim() || EMBEDDED_FIREBASE_CONFIG.appId
  };
  const snippet = `export const FIREBASE_CLIENTE = ${JSON.stringify(cfg, null, 2)};`;
  try {
    await navigator.clipboard.writeText(snippet);
    callbacks.showToast('Bloque FIREBASE_CLIENTE copiado para src/cliente.config.js.');
  } catch (_) {
    const ta = document.createElement('textarea');
    ta.value = snippet;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      callbacks.showToast('Bloque FIREBASE_CLIENTE copiado para src/cliente.config.js.');
    } catch (__) {
      callbacks.showToast('No se pudo copiar automáticamente.');
    }
    document.body.removeChild(ta);
  }
};