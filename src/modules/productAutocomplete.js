import { state } from '../config/state.js';
import { updatePreview } from '../canvas/proformaEngine.js';

let dropdownEl = null;
let activeItemId = null;
let activeInputEl = null;
let currentMatches = [];
let highlightedIndex = -1;

const normalizeSearchText = (str) =>
  String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();

const escHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const ensureDropdown = () => {
  if (dropdownEl && document.body.contains(dropdownEl)) return dropdownEl;
  dropdownEl = document.createElement('div');
  dropdownEl.id = 'productAutocompleteDropdown';
  dropdownEl.className =
    'hidden fixed z-[9999] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-y-auto max-h-64 divide-y divide-slate-100';
  document.body.appendChild(dropdownEl);
  return dropdownEl;
};

const positionDropdown = () => {
  if (!dropdownEl || !activeInputEl || dropdownEl.classList.contains('hidden')) return;
  const rect = activeInputEl.getBoundingClientRect();
  const minW = Math.max(rect.width, 310);
  const maxLeft = Math.max(8, window.innerWidth - minW - 12);
  dropdownEl.style.left = `${Math.min(rect.left, maxLeft)}px`;
  dropdownEl.style.width = `${minW}px`;

  const spaceBelow = window.innerHeight - rect.bottom;
  if (spaceBelow < 180 && rect.top > 200) {
    dropdownEl.style.top = 'auto';
    dropdownEl.style.bottom = `${window.innerHeight - rect.top + 4}px`;
  } else {
    dropdownEl.style.bottom = 'auto';
    dropdownEl.style.top = `${rect.bottom + 4}px`;
  }
};

export const closeProductAutocomplete = () => {
  if (dropdownEl) dropdownEl.classList.add('hidden');
  currentMatches = [];
  highlightedIndex = -1;
};

const selectProductMatch = (prod) => {
  if (!prod || activeItemId === null) return;
  const item = state.items.find((i) => i.id === activeItemId);
  if (item) {
    item.desc = prod.desc;
    item.cost = parseFloat(prod.cost) || 0;
    item.price = parseFloat(prod.price) || 0;
  }

  const descEl = document.getElementById(`desc_${activeItemId}`);
  const costEl = document.getElementById(`cost_${activeItemId}`);
  const priceEl = document.getElementById(`price_${activeItemId}`);
  if (descEl) descEl.value = prod.desc;
  if (costEl) costEl.value = prod.cost || '';
  if (priceEl) priceEl.value = prod.price || '';

  closeProductAutocomplete();
  updatePreview();
};

const renderDropdownItems = () => {
  const box = ensureDropdown();
  const sym = state.companyConfig?.currencySymbol || 'S/';

  if (currentMatches.length === 0) {
    closeProductAutocomplete();
    return;
  }

  box.innerHTML = currentMatches
    .map((p, idx) => {
      const isHi = idx === highlightedIndex;
      const rowBg = isHi ? 'bg-cyan-50 text-brand-corp' : 'bg-white hover:bg-slate-50 text-slate-800';
      return `
        <button type="button" data-pidx="${idx}" class="w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${rowBg}">
          <span class="text-xs font-bold truncate">${escHtml(p.desc)}</span>
          <span class="shrink-0 flex items-center gap-1.5 font-mono text-[11px]">
            <span class="px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 font-bold">${escHtml(sym)} ${(p.cost || 0).toFixed(2)}</span>
            <span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">${escHtml(sym)} ${(p.price || 0).toFixed(2)}</span>
          </span>
        </button>
      `;
    })
    .join('');

  box.querySelectorAll('button[data-pidx]').forEach((btn) => {
    btn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      const idx = parseInt(btn.dataset.pidx, 10);
      if (!Number.isNaN(idx) && currentMatches[idx]) {
        selectProductMatch(currentMatches[idx]);
      }
    });
  });

  box.classList.remove('hidden');
  positionDropdown();
};

export const openProductAutocomplete = (itemId, inputEl) => {
  activeItemId = itemId;
  activeInputEl = inputEl;

  const catalog = Array.isArray(state.productCatalog) ? state.productCatalog : [];
  if (catalog.length === 0) {
    closeProductAutocomplete();
    return;
  }

  const rawQuery = normalizeSearchText(inputEl?.value || '');
  const tokens = rawQuery.split(/\s+/).filter(Boolean);

  if (tokens.length === 0) {
    currentMatches = catalog.slice(0, 12);
  } else {
    currentMatches = catalog
      .filter((p) => {
        const target = normalizeSearchText(p.desc);
        return tokens.every((t) => target.includes(t));
      })
      .sort((a, b) => {
        const aStarts = normalizeSearchText(a.desc).startsWith(rawQuery) ? 0 : 1;
        const bStarts = normalizeSearchText(b.desc).startsWith(rawQuery) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.desc.localeCompare(b.desc);
      })
      .slice(0, 15);
  }

  highlightedIndex = currentMatches.length > 0 ? 0 : -1;
  renderDropdownItems();
};

export const handleProductAutocompleteKey = (event) => {
  if (!dropdownEl || dropdownEl.classList.contains('hidden') || currentMatches.length === 0) return;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    highlightedIndex = (highlightedIndex + 1) % currentMatches.length;
    renderDropdownItems();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    highlightedIndex = (highlightedIndex - 1 + currentMatches.length) % currentMatches.length;
    renderDropdownItems();
  } else if (event.key === 'Enter') {
    if (highlightedIndex >= 0 && currentMatches[highlightedIndex]) {
      event.preventDefault();
      selectProductMatch(currentMatches[highlightedIndex]);
    }
  } else if (event.key === 'Escape' || event.key === 'Tab') {
    closeProductAutocomplete();
  }
};

export const initProductAutocomplete = () => {
  ensureDropdown();
  document.addEventListener('click', (ev) => {
    if (!dropdownEl || dropdownEl.classList.contains('hidden')) return;
    if (ev.target === activeInputEl || dropdownEl.contains(ev.target)) return;
    closeProductAutocomplete();
  });
  window.addEventListener('resize', positionDropdown);
  window.addEventListener('scroll', positionDropdown, true);
};
