import { state } from '../config/state.js';
import { updatePreview } from '../canvas/proformaEngine.js';

let menuEl = null;
let activeItemId = null;
let activeInputEl = null;
let currentMatches = [];
let selectedIndex = -1;

const ensureMenuElement = () => {
  if (menuEl) return menuEl;
  menuEl = document.createElement('div');
  menuEl.id = 'productAutocompleteMenu';
  menuEl.className =
    'hidden fixed z-[90] bg-white border border-cyan-300 rounded-xl shadow-2xl overflow-y-auto max-h-64 divide-y divide-slate-100';
  document.body.appendChild(menuEl);
  return menuEl;
};

export const closeProductAutocomplete = () => {
  if (menuEl) menuEl.classList.add('hidden');
  activeItemId = null;
  activeInputEl = null;
  currentMatches = [];
  selectedIndex = -1;
};

const positionMenu = () => {
  if (!menuEl || !activeInputEl) return;
  const rect = activeInputEl.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const menuW = Math.max(rect.width, 320);

  menuEl.style.width = `${Math.min(menuW, window.innerWidth - 24)}px`;
  menuEl.style.left = `${Math.min(rect.left, window.innerWidth - menuW - 12)}px`;

  if (spaceBelow < 220 && rect.top > 240) {
    menuEl.style.top = 'auto';
    menuEl.style.bottom = `${window.innerHeight - rect.top + 4}px`;
  } else {
    menuEl.style.bottom = 'auto';
    menuEl.style.top = `${rect.bottom + 4}px`;
  }
};

const selectMatch = (prod) => {
  if (!prod || activeItemId === null) return;
  const item = state.items.find((i) => i.id === activeItemId);
  if (!item) return;

  item.desc = (prod.desc || '').toUpperCase();
  item.cost = parseFloat(prod.cost) || 0;
  item.price = parseFloat(prod.price) || 0;

  const dEl = document.getElementById(`desc_${activeItemId}`);
  const cEl = document.getElementById(`cost_${activeItemId}`);
  const pEl = document.getElementById(`price_${activeItemId}`);

  if (dEl) dEl.value = item.desc;
  if (cEl) cEl.value = item.cost || '';
  if (pEl) pEl.value = item.price || '';

  closeProductAutocomplete();
  updatePreview();
};

const renderMenu = () => {
  const menu = ensureMenuElement();
  const sym = state.companyConfig?.currencySymbol || 'S/';

  if (currentMatches.length === 0) {
    menu.classList.add('hidden');
    return;
  }

  menu.innerHTML = '';
  currentMatches.forEach((prod, idx) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors ${
      idx === selectedIndex ? 'bg-blue-50 text-brand-corp' : 'hover:bg-slate-50 text-slate-800'
    }`;

    row.innerHTML = `
      <span class="text-xs font-bold leading-snug line-clamp-2 flex-1">${prod.desc}</span>
      <span class="flex items-center gap-1.5 shrink-0 font-mono text-[11px]">
        <span class="px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 font-bold" title="Costo">
          ${sym} ${(prod.cost || 0).toFixed(2)}
        </span>
        <span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-extrabold" title="P. Venta">
          ${sym} ${(prod.price || 0).toFixed(2)}
        </span>
      </span>
    `;

    row.addEventListener('mousedown', (e) => {
      e.preventDefault();
      selectMatch(prod);
    });

    menu.appendChild(row);
  });

  positionMenu();
  menu.classList.remove('hidden');
};

export const openProductAutocomplete = (itemId, inputEl) => {
  if (!state.productCatalog || state.productCatalog.length === 0) {
    closeProductAutocomplete();
    return;
  }

  activeItemId = itemId;
  activeInputEl = inputEl;

  const query = (inputEl.value || '').trim().toUpperCase();
  const terms = query.split(/\s+/).filter(Boolean);

  currentMatches = state.productCatalog
    .filter((p) => {
      if (terms.length === 0) return true;
      const desc = (p.desc || '').toUpperCase();
      return terms.every((t) => desc.includes(t));
    })
    .slice(0, 12);

  selectedIndex = currentMatches.length > 0 ? 0 : -1;
  renderMenu();
};

export const handleProductAutocompleteKey = (event) => {
  if (!menuEl || menuEl.classList.contains('hidden') || currentMatches.length === 0) return;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    selectedIndex = (selectedIndex + 1) % currentMatches.length;
    renderMenu();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    selectedIndex = (selectedIndex - 1 + currentMatches.length) % currentMatches.length;
    renderMenu();
  } else if (event.key === 'Enter' && selectedIndex >= 0) {
    event.preventDefault();
    selectMatch(currentMatches[selectedIndex]);
  } else if (event.key === 'Escape') {
    closeProductAutocomplete();
  }
};

export const initProductAutocomplete = () => {
  document.addEventListener('click', (e) => {
    if (
      menuEl &&
      !menuEl.classList.contains('hidden') &&
      !menuEl.contains(e.target) &&
      e.target !== activeInputEl
    ) {
      closeProductAutocomplete();
    }
  });

  window.addEventListener('resize', closeProductAutocomplete);
  window.addEventListener('scroll', closeProductAutocomplete, true);
};