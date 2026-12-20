import { callbacks } from '../config/state.js';

let toastTimer = null;

export const showToast = (message) => {
  const toast = document.getElementById('toastNotification');
  const msgEl = document.getElementById('toastMessage');
  if (!toast || !msgEl) return;
  msgEl.innerText = message;
  toast.classList.remove('hidden');
  callbacks.refreshIcons();
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, 3400);
};

export const closeConfirmModal = () => {
  const modal = document.getElementById('confirmModal');
  if (modal) modal.classList.add('hidden');
};

export const askConfirm = (title, message, onConfirm) => {
  const modal = document.getElementById('confirmModal');
  const titleEl = document.getElementById('confirmModalTitle');
  const msgEl = document.getElementById('confirmModalMessage');
  const okBtn = document.getElementById('confirmModalOkBtn');
  if (!modal || !okBtn) {
    if (typeof onConfirm === 'function') onConfirm();
    return;
  }
  if (titleEl) titleEl.innerText = title || 'Confirmar';
  if (msgEl) msgEl.innerText = message || '';
  okBtn.onclick = () => {
    closeConfirmModal();
    if (typeof onConfirm === 'function') onConfirm();
  };
  modal.classList.remove('hidden');
  callbacks.refreshIcons();
};

export const openWipModal = (moduleName) => {
  const modal = document.getElementById('wipModal');
  const title = document.getElementById('wipModalTitle');
  const desc = document.getElementById('wipModalDesc');
  if (title) title.innerText = moduleName || 'Módulo en Desarrollo';
  if (desc) {
    desc.innerText = `Se está trabajando en la página de "${moduleName}". Muy pronto estará habilitada e integrada con la base de datos de tu empresa.`;
  }
  if (modal) modal.classList.remove('hidden');
  callbacks.refreshIcons();
};

export const closeWipModal = () => {
  const modal = document.getElementById('wipModal');
  if (modal) modal.classList.add('hidden');
};

export const toggleMenu = () => {
  const menu = document.getElementById('menuDropdown');
  if (menu) menu.classList.toggle('hidden');
};

export const initGlobalMenuListener = () => {
  document.addEventListener('click', (event) => {
    const menu = document.getElementById('menuDropdown');
    if (
      menu &&
      !menu.classList.contains('hidden') &&
      !menu.contains(event.target) &&
      !event.target.closest('button[onclick="window.toggleMenu()"]')
    ) {
      menu.classList.add('hidden');
    }
  });
};