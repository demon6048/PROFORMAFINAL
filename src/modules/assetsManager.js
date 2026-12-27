import { DEFAULT_PASS_B64, normalizeImgurUrl } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import { previewContract } from '../canvas/contractEngine.js';

export const loadImageFromSource = (src, cb) => {
  const cleanSrc = normalizeImgurUrl(src);
  if (!cleanSrc) {
    cb(null);
    return;
  }
  const img = new Image();
  if (!cleanSrc.startsWith('data:')) {
    img.crossOrigin = 'Anonymous';
    img.referrerPolicy = 'no-referrer';
  }
  img.onload = () => cb(img);
  img.onerror = () => cb(null);
  img.src = cleanSrc;
};

export const loadCompanyAssets = () => {
  const c = state.companyConfig;
  loadImageFromSource(c.logoData, (img) => {
    state.logoImgObj = img;
    callbacks.updatePreview();
    if (
      state.lastPreviewedContractId &&
      !document.getElementById('contractPreviewBox')?.classList.contains('hidden')
    ) {
      previewContract(state.lastPreviewedContractId);
    }
  });
  loadImageFromSource(c.bgData, (img) => {
    state.bgImgObj = img;
    callbacks.updatePreview();
  });
  loadImageFromSource(c.sigData, (img) => {
    state.sigImgObj = img;
    if (
      state.lastPreviewedContractId &&
      !document.getElementById('contractPreviewBox')?.classList.contains('hidden')
    ) {
      previewContract(state.lastPreviewedContractId);
    }
  });
};

export const applyCompanyConfigToUI = (triggerPreview = true) => {
  /* FAVICON_HOOK_APPLY */
  applyFaviconToDocument(state.companyConfig?.faviconData || state.companyConfig?.logoData || '');

  const c = state.companyConfig;
  document.title = `${c.appName} - ${c.companyName}`;

  const preName = document.getElementById('preloaderAppName');
  const preSub = document.getElementById('preloaderSubName');
  const loginSub = document.getElementById('loginSubtitleText');
  const loginFooter = document.getElementById('loginFooterBadge');
  const headerTitle = document.getElementById('headerBrandTitle');
  const passHint = document.getElementById('defaultPassHint');

  if (preName) preName.innerText = c.appName || 'PROFORMATECH';
  if (preSub) preSub.innerText = c.appSubtitle || c.companyName || 'SISTEMA EMPRESARIAL';
  if (loginSub) loginSub.innerText = `Ingresa la clave maestra para administrar ${c.companyName || c.appName}`;
  if (loginFooter) loginFooter.innerText = `Firebase Cloud • ${c.companyName || c.appName}`;
  if (headerTitle) headerTitle.innerText = c.appName || 'PROFORMATECH';

  if (passHint) {
    if (c.accessPasswordB64 && c.accessPasswordB64 !== DEFAULT_PASS_B64) {
      passHint.classList.add('hidden');
    } else {
      passHint.classList.remove('hidden');
    }
  }

  const renderLogoSlot = (elId, fallbackIconHtml, isLightBg = false) => {
    const slot = document.getElementById(elId);
    if (!slot) return;
    const logoSrc = normalizeImgurUrl(c.logoData);
    if (logoSrc) {
      slot.className = isLightBg
        ? 'w-11 h-11 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-sm shrink-0 overflow-hidden p-1'
        : 'w-20 h-20 rounded-2xl bg-white/95 border border-cyan-400/40 flex items-center justify-center shadow-2xl shadow-cyan-500/20 mb-4 overflow-hidden p-2';
      slot.innerHTML = `<img src="${logoSrc}" alt="Logo" referrerpolicy="no-referrer" crossorigin="anonymous" class="w-full h-full object-contain">`;
    } else {
      slot.className = isLightBg
        ? 'w-10 h-10 rounded-xl bg-gradient-to-br from-brand-corp via-brand-tech to-brand-accent flex items-center justify-center text-white shadow-lg shadow-brand-tech/30 shrink-0 overflow-hidden p-1'
        : 'w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-corp via-brand-tech to-brand-accent flex items-center justify-center text-white shadow-xl shadow-cyan-500/25 mb-4 overflow-hidden p-2';
      slot.innerHTML = fallbackIconHtml;
    }
  };

  renderLogoSlot('preloaderLogoBox', '<i data-lucide="cpu" class="w-9 h-9"></i>', false);
  renderLogoSlot('loginLogoBox', '<i data-lucide="shield-lock" class="w-8 h-8"></i>', false);
  renderLogoSlot('headerLogoContainer', '<i data-lucide="cpu" class="w-6 h-6"></i>', true);

  const prefEl = document.getElementById('ui_profPrefix');
  if (prefEl) prefEl.innerText = c.profPrefix || 'PF-';

  document.querySelectorAll('.ui-currency-sym').forEach((el) => {
    el.innerText = c.currencySymbol || 'S/';
  });

  const taxLabelEl = document.getElementById('ui_taxCheckboxLabel');
  if (taxLabelEl) {
    taxLabelEl.innerText = `Activar cobro de ${c.taxName || 'I.G.V.'} (${c.taxRate ?? 18}%)`;
  }

  const walletLabelEl = document.getElementById('ui_walletFieldLabel');
  if (walletLabelEl) {
    walletLabelEl.innerText = `Número ${c.walletLabel || 'Yape'}`;
  }

  if (!state.currentEditId && !state.draftRestored) {
    const fGar = document.getElementById('f_obsGarantia');
    const fEnt = document.getElementById('f_obsEntrega');
    const fVal = document.getElementById('f_obsValidez');
    const fYape = document.getElementById('f_yape');
    if (fGar && !fGar.dataset.userEdited) fGar.value = c.defaultGarantia || '';
    if (fEnt && !fEnt.dataset.userEdited) fEnt.value = c.defaultEntrega || '';
    if (fVal && !fVal.dataset.userEdited) fVal.value = c.defaultValidez || '';
    if (fYape && !fYape.dataset.userEdited) fYape.value = c.walletDefaultNumber || '';
  }

  loadCompanyAssets();
  callbacks.refreshIcons();
  if (triggerPreview) callbacks.updatePreview();
};

const compressImageFile = (file, maxW, maxH, forcePng = true, quality = 0.82) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!forcePng) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
        }
        ctx.drawImage(img, 0, 0, w, h);
        const mime = forcePng ? 'image/png' : 'image/jpeg';
        resolve(canvas.toDataURL(mime, quality));
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export const renderConfigAssetPreview = (fieldKey) => {
  /* FAVICON_HOOK_PREVIEW */
  if (fieldKey === 'faviconData') { renderFaviconPreview(); return; }

  const map = {
    logoData: { box: 'preview_set_logo', emptyText: 'Sin logo personalizado' },
    bgData: { box: 'preview_set_bg', emptyText: 'Fondo Tech Automático' },
    sigData: { box: 'preview_set_sig', emptyText: 'Sin firma digital cargada' }
  };
  const target = map[fieldKey];
  if (!target) return;
  const box = document.getElementById(target.box);
  const val = normalizeImgurUrl(state.draftCompanyAssets[fieldKey]);
  if (!box) return;
  if (val) {
    box.innerHTML = `<img src="${val}" referrerpolicy="no-referrer" crossorigin="anonymous" class="max-w-full max-h-full object-contain rounded" onerror="this.parentElement.innerHTML='<span class=\\'text-xs text-rose-500 font-bold\\'>Error al cargar imagen (usa enlace directo i.imgur.com)</span>'">`;
  } else {
    box.innerHTML = `<span class="text-xs text-slate-400 font-semibold">${target.emptyText}</span>`;
  }
};

export const handleConfigAssetUpload = async (event, fieldKey) => {
  /* FAVICON_HOOK_UPLOAD */
  if (event === 'faviconData') { handleFaviconUploadInternal(fieldKey); return; }

  const file = event.target.files?.[0];
  if (!file) return;
  try {
    let dataUrl = '';
    if (fieldKey === 'logoData') dataUrl = await compressImageFile(file, 520, 260, true, 0.9);
    else if (fieldKey === 'sigData') dataUrl = await compressImageFile(file, 420, 200, true, 0.9);
    else dataUrl = await compressImageFile(file, 1000, 1414, false, 0.72);

    state.draftCompanyAssets[fieldKey] = dataUrl;
    const urlInputMap = { logoData: 'set_logoUrl', bgData: 'set_bgUrl', sigData: 'set_sigUrl' };
    const urlInput = document.getElementById(urlInputMap[fieldKey]);
    if (urlInput) urlInput.value = '(Imagen optimizada cargada)';
    renderConfigAssetPreview(fieldKey);
    callbacks.showToast('Imagen optimizada y lista para guardar en Firebase.');
  } catch (err) {
    console.error('Error al procesar imagen:', err);
    callbacks.showToast('No se pudo procesar la imagen seleccionada.');
  } finally {
    event.target.value = '';
  }
};

export const handleConfigAssetUrl = (fieldKey, url) => {
  /* FAVICON_HOOK_URL */
  if (fieldKey === 'faviconData') { handleFaviconUrlInternal(url); return; }

  const trimmed = (url || '').trim();
  if (trimmed === '(Imagen optimizada cargada)') return;
  state.draftCompanyAssets[fieldKey] = normalizeImgurUrl(trimmed);
  renderConfigAssetPreview(fieldKey);
};

export const clearConfigAsset = (fieldKey) => {
  /* FAVICON_HOOK_CLEAR */
  if (fieldKey === 'faviconData') { clearFaviconInternal(); return; }

  state.draftCompanyAssets[fieldKey] = '';
  const urlInputMap = { logoData: 'set_logoUrl', bgData: 'set_bgUrl', sigData: 'set_sigUrl' };
  const urlInput = document.getElementById(urlInputMap[fieldKey]);
  if (urlInput) urlInput.value = '';
  renderConfigAssetPreview(fieldKey);
};

/* FAVICON_MODULE_ENGINE */
const normalizeFaviconUrl = (rawUrl) => {
  const url = String(rawUrl || '').trim();
  if (!url || url.startsWith('data:')) return url;
  const m = url.match(/^https?:\/\/(?:www\.)?imgur\.com\/([a-zA-Z0-9]+)(?:\.[a-zA-Z0-9]+)?\/?$/i);
  if (m && m[1] && !['a', 'gallery', 't', 'r'].includes(m[1].toLowerCase())) {
    return `https://i.imgur.com/${m[1]}.png`;
  }
  return url;
};

const detectIconMimeType = (src) => {
  const lower = String(src || '').toLowerCase();
  if (lower.startsWith('data:image/png') || lower.endsWith('.png')) return 'image/png';
  if (lower.startsWith('data:image/jpeg') || lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.startsWith('data:image/webp') || lower.endsWith('.webp')) return 'image/webp';
  if (lower.startsWith('data:image/x-icon') || lower.endsWith('.ico')) return 'image/x-icon';
  return 'image/svg+xml';
};

export const applyFaviconToDocument = (rawSrc = '') => {
  if (typeof document === 'undefined') return;
  const normalized = normalizeFaviconUrl(rawSrc) || '/favicon.svg';
  const mime = detectIconMimeType(normalized);

  const upsertLink = (id, rel) => {
    let link = document.getElementById(id);
    if (!link) {
      link = document.createElement('link');
      link.id = id;
      link.rel = rel;
      document.head.appendChild(link);
    }
    link.type = mime;
    link.href = normalized;
  };

  upsertLink('appFavicon', 'icon');
  upsertLink('appShortcutIcon', 'shortcut icon');
  upsertLink('appAppleTouchIcon', 'apple-touch-icon');
};

const renderFaviconPreview = () => {
  const raw = state.draftCompanyAssets?.faviconData || '';
  const effectiveSrc = raw || state.draftCompanyAssets?.logoData || '/favicon.svg';
  const box = document.getElementById('set_faviconPreview');
  const tabIcon = document.getElementById('set_faviconTabIcon');
  const tabTitle = document.getElementById('set_faviconTabTitle');

  if (box) {
    box.innerHTML = raw
      ? `<img src="${raw}" class="w-10 h-10 object-contain rounded" alt="Favicon">`
      : `<img src="${effectiveSrc}" class="w-10 h-10 object-contain opacity-65 rounded" alt="Favicon por defecto">`;
  }
  if (tabIcon) {
    tabIcon.src = effectiveSrc;
  }
  if (tabTitle) {
    const appName = document.getElementById('set_appName')?.value || state.companyConfig?.appName || 'PROFORMATECH';
    tabTitle.innerText = appName;
  }
};

const handleFaviconUploadInternal = (inputOrEvent) => {
  const input = inputOrEvent?.target || inputOrEvent;
  const file = input?.files?.[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (ev) => {
    const rawData = ev.target?.result;
    if (!rawData) return;

    // Si es SVG se conserva vectorial sin rasterizar
    if (file.type === 'image/svg+xml' || String(file.name || '').toLowerCase().endsWith('.svg')) {
      state.draftCompanyAssets.faviconData = rawData;
      const urlEl = document.getElementById('set_faviconUrl');
      if (urlEl) urlEl.value = '(Favicon SVG optimizado cargado)';
      renderFaviconPreview();
      applyFaviconToDocument(rawData);
      callbacks.showToast('Favicon SVG cargado. Recuerda pulsar "Guardar Configuración".');
      return;
    }

    // Convierte a PNG 128x128 manteniendo transparencia para nitidez en pestañas y móviles
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, size, size);
      const scale = Math.min(size / img.width, size / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
      const pngData = canvas.toDataURL('image/png');

      state.draftCompanyAssets.faviconData = pngData;
      const urlEl = document.getElementById('set_faviconUrl');
      if (urlEl) urlEl.value = '(Favicon PNG 128x128 cargado)';
      renderFaviconPreview();
      applyFaviconToDocument(pngData);
      callbacks.showToast('Favicon optimizado cargado. Pulsa "Guardar Configuración".');
    };
    img.src = rawData;
  };
  reader.readAsDataURL(file);
  if (input) input.value = '';
};

const handleFaviconUrlInternal = (valOrInput) => {
  const rawVal =
    typeof valOrInput === 'string'
      ? valOrInput
      : valOrInput?.value ?? valOrInput?.target?.value ?? '';
  const trimmed = String(rawVal || '').trim();
  if (trimmed.startsWith('(Favicon')) return;
  const normalized = normalizeFaviconUrl(trimmed);
  state.draftCompanyAssets.faviconData = normalized;
  renderFaviconPreview();
  applyFaviconToDocument(normalized || state.draftCompanyAssets.logoData || '/favicon.svg');
};

const clearFaviconInternal = () => {
  state.draftCompanyAssets.faviconData = '';
  const urlEl = document.getElementById('set_faviconUrl');
  if (urlEl) urlEl.value = '';
  renderFaviconPreview();
  applyFaviconToDocument(state.draftCompanyAssets.logoData || '/favicon.svg');
  callbacks.showToast('Favicon restablecido.');
};

export const useLogoAsFavicon = () => {
  const logoSrc = state.draftCompanyAssets?.logoData || state.companyConfig?.logoData || '';
  if (!logoSrc) {
    callbacks.showToast('Primero carga o pega un Logo de Empresa arriba.');
    return;
  }
  state.draftCompanyAssets.faviconData = logoSrc;
  const urlEl = document.getElementById('set_faviconUrl');
  if (urlEl) {
    urlEl.value = logoSrc.startsWith('data:') ? '(Usando Logo de Empresa)' : logoSrc;
  }
  renderFaviconPreview();
  applyFaviconToDocument(logoSrc);
  callbacks.showToast('Logo asignado como Favicon. Pulsa "Guardar Configuración".');
};

