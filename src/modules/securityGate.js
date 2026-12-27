import { EMBEDDED_FIREBASE_CONFIG, INITIAL_CLIENT_PASSWORD } from '../config/firebaseConfig.js';
import {
  AUTH_COOKIE_NAME,
  AUTH_SESSION_KEY,
  DEFAULT_PASS_B64,
  withTimeout
} from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import {
  initFirebaseEngine,
  formatFirebaseErrorEs,
  setCloudStatus,
  updateFirebaseDiagnosticUI
} from '../services/firebaseService.js';
import { saveAutoDraft } from '../services/draftService.js';
import { initDefaults } from './proformaForm.js';

const setAuthCookie = (days) => {
  try {
    const maxAge = days > 0 ? days * 24 * 60 * 60 : 0;
    document.cookie = `${AUTH_COOKIE_NAME}=${days > 0 ? '1' : ''}; max-age=${maxAge}; path=/; SameSite=Lax`;
  } catch (_) {}
};

const hasPersistentAuth = () => {
  try {
    const inCookie = document.cookie.split(';').some((c) => c.trim() === `${AUTH_COOKIE_NAME}=1`);
    const inSession = sessionStorage.getItem(AUTH_SESSION_KEY) === '1';
    return inCookie || inSession;
  } catch (_) {
    return false;
  }
};

export const togglePasswordVisibility = () => {
  const input = document.getElementById('authPasswordInput');
  const icon = document.getElementById('authEyeIcon');
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    if (icon) icon.setAttribute('data-lucide', 'eye-off');
  } else {
    input.type = 'password';
    if (icon) icon.setAttribute('data-lucide', 'eye');
  }
  callbacks.refreshIcons();
};

export const unlockAppInterface = () => {
  const overlay = document.getElementById('securityOverlay');
  if (overlay) {
    overlay.style.opacity = '0';
    setTimeout(() => {
      overlay.classList.add('hidden');
      overlay.style.opacity = '1';
    }, 420);
  }
  if (!state.appDataInitialized) {
    state.appDataInitialized = true;
    initDefaults();
  }
};

export const verifyAppPassword = (e) => {
  if (e) e.preventDefault();
  const input = document.getElementById('authPasswordInput');
  const rememberCheck = document.getElementById('authRememberCheck');
  const errEl = document.getElementById('authErrorMsg');
  const card = document.getElementById('loginStage');
  const typed = input ? input.value : '';

  const expectedToken = state.companyConfig.accessPasswordB64 || DEFAULT_PASS_B64;
  let isValid = false;
  try {
    isValid = btoa(typed) === expectedToken;
  } catch (_) {
    isValid = false;
  }

  if (isValid) {
    if (errEl) errEl.classList.add('hidden');
    sessionStorage.setItem(AUTH_SESSION_KEY, '1');
    if (rememberCheck && rememberCheck.checked) {
      setAuthCookie(365);
    } else {
      setAuthCookie(0);
    }
    if (input) input.value = '';
    unlockAppInterface();
    callbacks.showToast(`Bienvenido a ${state.companyConfig.companyName || state.companyConfig.appName}.`);
  } else {
    if (errEl) errEl.classList.remove('hidden');
    if (card) {
      card.classList.remove('animate-shake');
      void card.offsetWidth;
      card.classList.add('animate-shake');
    }
    if (input) {
      input.value = '';
      input.focus();
    }
  }
};

export const lockAppSession = () => {
  saveAutoDraft(true);
  sessionStorage.removeItem(AUTH_SESSION_KEY);
  setAuthCookie(0);

  const overlay = document.getElementById('securityOverlay');
  const preloader = document.getElementById('preloaderStage');
  const login = document.getElementById('loginStage');
  const errEl = document.getElementById('authErrorMsg');
  const input = document.getElementById('authPasswordInput');

  if (preloader) preloader.classList.add('hidden');
  if (login) login.classList.remove('hidden');
  if (errEl) errEl.classList.add('hidden');
  if (overlay) {
    overlay.classList.remove('hidden');
    overlay.style.opacity = '1';
  }
  callbacks.refreshIcons();
  if (input) {
    input.type = 'password';
    input.value = '';
    setTimeout(() => input.focus(), 100);
  }
};

export const initSecurityGate = async () => {
  const bar = document.getElementById('preloaderBar');
  const txt = document.getElementById('preloaderText');
  const preloader = document.getElementById('preloaderStage');
  const login = document.getElementById('loginStage');
  const passHint = document.getElementById('defaultPassHint');

  if (passHint) {
    passHint.innerHTML = `Clave inicial: <strong class="text-white">${INITIAL_CLIENT_PASSWORD}</strong> (cámbiala en Configuración)`;
  }

  callbacks.refreshIcons();
  if (bar) bar.style.width = '30%';
  if (txt) txt.innerText = `Conectando con Firebase (${EMBEDDED_FIREBASE_CONFIG.projectId})...`;

  let fbOk = false;
  try {
    fbOk = await withTimeout(initFirebaseEngine(), 14000, 'Timeout global de conexión Firebase');
  } catch (err) {
    console.warn('Timeout global en arranque Firebase:', err);
    state.fbLastError = formatFirebaseErrorEs(err);
    setCloudStatus('error');
    updateFirebaseDiagnosticUI();
  }

  if (bar) bar.style.width = '75%';
  if (txt) txt.innerText = fbOk ? 'Cargando motor gráfico 300 DPI...' : 'Iniciando en modo contingencia...';

  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 700))]);
    } catch (_) {}
  }

  if (bar) bar.style.width = '100%';
  if (txt) txt.innerText = 'Verificando credenciales...';

  setTimeout(() => {
    if (state.companyConfig.requirePassword === false || hasPersistentAuth()) {
      unlockAppInterface();
    } else {
      if (preloader) preloader.classList.add('hidden');
      if (login) login.classList.remove('hidden');
      callbacks.refreshIcons();
      const input = document.getElementById('authPasswordInput');
      if (input) input.focus();
    }
    if (!fbOk && state.fbLastError) {
      callbacks.showToast('Aviso Firebase: revisa la conexión en Firebase Console.');
    }
  }, 350);
};