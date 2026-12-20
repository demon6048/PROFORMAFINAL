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
  const trimmed = (url || '').trim();
  if (trimmed === '(Imagen optimizada cargada)') return;
  state.draftCompanyAssets[fieldKey] = normalizeImgurUrl(trimmed);
  renderConfigAssetPreview(fieldKey);
};

export const clearConfigAsset = (fieldKey) => {
  state.draftCompanyAssets[fieldKey] = '';
  const urlInputMap = { logoData: 'set_logoUrl', bgData: 'set_bgUrl', sigData: 'set_sigUrl' };
  const urlInput = document.getElementById(urlInputMap[fieldKey]);
  if (urlInput) urlInput.value = '';
  renderConfigAssetPreview(fieldKey);
};