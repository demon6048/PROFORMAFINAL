import { state } from '../config/state.js';
import { updatePreview } from '../canvas/proformaEngine.js';

let clientDropdownEl = null;
let clientInputEl = null;
let clientMatches = [];
let clientHighlightedIdx = -1;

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

const buildUniqueClientsFromDb = () => {
  const map = new Map();

  // Recorre proformas de más reciente a más antigua para conservar datos actualizados
  const list = Array.isArray(state.proformasList) ? state.proformasList : [];
  list.forEach((pf) => {
    const rawName = String(pf?.clientName || '').trim();
    if (!rawName || rawName.toUpperCase() === 'SIN NOMBRE') return;
    const key = normalizeSearchText(rawName);
    if (!key) return;

    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        name: rawName,
        doc: String(pf.clientDoc || '').trim(),
        phone: String(pf.clientPhone || '').trim(),
        address: String(pf.clientAddress || '').trim(),
        count: 1
      });
    } else {
      existing.count += 1;
      if (!existing.doc && pf.clientDoc) existing.doc = String(pf.clientDoc).trim();
      if (!existing.phone && pf.clientPhone) existing.phone = String(pf.clientPhone).trim();
      if (!existing.address && pf.clientAddress) existing.address = String(pf.clientAddress).trim();
    }
  });

  // También integra localClientsDB si existe
  const locals = Array.isArray(state.localClientsDB) ? state.localClientsDB : [];
  locals.forEach((cl) => {
    const rawName = String(cl?.name || cl?.clientName || '').trim();
    if (!rawName || rawName.toUpperCase() === 'SIN NOMBRE') return;
    const key = normalizeSearchText(rawName);
    if (!key || map.has(key)) return;
    map.set(key, {
      name: rawName,
      doc: String(cl.doc || cl.clientDoc || '').trim(),
      phone: String(cl.phone || cl.clientPhone || '').trim(),
      address: String(cl.address || cl.clientAddress || '').trim(),
      count: 1
    });
  });

  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
};

const ensureClientDropdown = () => {
  if (clientDropdownEl && document.body.contains(clientDropdownEl)) return clientDropdownEl;
  clientDropdownEl = document.createElement('div');
  clientDropdownEl.id = 'clientAutocompleteDropdown';
  clientDropdownEl.className =
    'hidden fixed z-[9999] bg-white border border-slate-200 rounded-xl shadow-2xl overflow-y-auto max-h-64 divide-y divide-slate-100';
  document.body.appendChild(clientDropdownEl);
  return clientDropdownEl;
};

const positionClientDropdown = () => {
  if (!clientDropdownEl || !clientInputEl || clientDropdownEl.classList.contains('hidden')) return;
  const rect = clientInputEl.getBoundingClientRect();
  const minW = Math.max(rect.width, 300);
  const maxLeft = Math.max(8, window.innerWidth - minW - 12);
  clientDropdownEl.style.left = `${Math.min(rect.left, maxLeft)}px`;
  clientDropdownEl.style.width = `${minW}px`;

  const spaceBelow = window.innerHeight - rect.bottom;
  if (spaceBelow < 180 && rect.top > 200) {
    clientDropdownEl.style.top = 'auto';
    clientDropdownEl.style.bottom = `${window.innerHeight - rect.top + 4}px`;
  } else {
    clientDropdownEl.style.bottom = 'auto';
    clientDropdownEl.style.top = `${rect.bottom + 4}px`;
  }
};

export const closeClientAutocomplete = () => {
  if (clientDropdownEl) clientDropdownEl.classList.add('hidden');
  clientMatches = [];
  clientHighlightedIdx = -1;
};

const selectClientMatch = (client) => {
  if (!client) return;
  const nameEl = document.getElementById('f_clientName');
  const docEl = document.getElementById('f_clientDoc');
  const phoneEl = document.getElementById('f_clientPhone');
  const addrEl = document.getElementById('f_clientAddress');

  if (nameEl) nameEl.value = client.name;
  if (docEl && client.doc) docEl.value = client.doc;
  if (phoneEl && client.phone) phoneEl.value = client.phone;
  if (addrEl && client.address) addrEl.value = client.address;

  closeClientAutocomplete();
  updatePreview();
};

const renderClientDropdown = () => {
  const box = ensureClientDropdown();
  if (clientMatches.length === 0) {
    closeClientAutocomplete();
    return;
  }

  box.innerHTML = clientMatches
    .map((cl, idx) => {
      const isHi = idx === clientHighlightedIdx;
      const rowBg = isHi ? 'bg-indigo-50 text-brand-corp' : 'bg-white hover:bg-slate-50 text-slate-800';
      const subParts = [];
      if (cl.doc) subParts.push(`DOC: ${escHtml(cl.doc)}`);
      if (cl.phone) subParts.push(`TEL: ${escHtml(cl.phone)}`);
      if (cl.address) subParts.push(escHtml(cl.address));
      const subLine =
        subParts.length > 0
          ? `<span class="block text-[10px] text-slate-500 font-mono truncate mt-0.5">${subParts.join(' • ')}</span>`
          : '';

      return `
        <button type="button" data-cidx="${idx}" class="w-full text-left px-3 py-2.5 transition-colors ${rowBg}">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold truncate">${escHtml(cl.name)}</span>
            <span class="shrink-0 text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">${cl.count} prof.</span>
          </div>
          ${subLine}
        </button>
      `;
    })
    .join('');

  box.querySelectorAll('button[data-cidx]').forEach((btn) => {
    btn.addEventListener('mousedown', (ev) => {
      ev.preventDefault();
      const idx = parseInt(btn.dataset.cidx, 10);
      if (!Number.isNaN(idx) && clientMatches[idx]) {
        selectClientMatch(clientMatches[idx]);
      }
    });
  });

  box.classList.remove('hidden');
  positionClientDropdown();
};

export const openClientAutocomplete = (inputEl = null) => {
  clientInputEl = inputEl || document.getElementById('f_clientName');
  if (!clientInputEl) return;

  const clients = buildUniqueClientsFromDb();
  if (clients.length === 0) {
    closeClientAutocomplete();
    return;
  }

  const rawQuery = normalizeSearchText(clientInputEl.value || '');
  const tokens = rawQuery.split(/\s+/).filter(Boolean);

  if (tokens.length === 0) {
    clientMatches = clients.slice(0, 12);
  } else {
    clientMatches = clients
      .filter((cl) => {
        const haystack = normalizeSearchText(`${cl.name} ${cl.doc} ${cl.phone}`);
        return tokens.every((t) => haystack.includes(t));
      })
      .sort((a, b) => {
        const aStarts = normalizeSearchText(a.name).startsWith(rawQuery) ? 0 : 1;
        const bStarts = normalizeSearchText(b.name).startsWith(rawQuery) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 15);
  }

  clientHighlightedIdx = clientMatches.length > 0 ? 0 : -1;
  renderClientDropdown();
};

export const handleClientAutocompleteKey = (event) => {
  if (!clientDropdownEl || clientDropdownEl.classList.contains('hidden') || clientMatches.length === 0) return;

  if (event.key === 'ArrowDown') {
    event.preventDefault();
    clientHighlightedIdx = (clientHighlightedIdx + 1) % clientMatches.length;
    renderClientDropdown();
  } else if (event.key === 'ArrowUp') {
    event.preventDefault();
    clientHighlightedIdx = (clientHighlightedIdx - 1 + clientMatches.length) % clientMatches.length;
    renderClientDropdown();
  } else if (event.key === 'Enter') {
    if (clientHighlightedIdx >= 0 && clientMatches[clientHighlightedIdx]) {
      event.preventDefault();
      selectClientMatch(clientMatches[clientHighlightedIdx]);
    }
  } else if (event.key === 'Escape' || event.key === 'Tab') {
    closeClientAutocomplete();
  }
};

export const initClientAutocomplete = () => {
  ensureClientDropdown();
  const input = document.getElementById('f_clientName');
  if (input && !input.dataset.clientAcBound) {
    input.dataset.clientAcBound = '1';
    // Desactiva el datalist nativo para que no tape nuestro autocompletado inteligente
    input.removeAttribute('list');
    input.setAttribute('autocomplete', 'off');

    input.addEventListener('focus', () => openClientAutocomplete(input));
    input.addEventListener('input', () => openClientAutocomplete(input));
    input.addEventListener('keydown', handleClientAutocompleteKey);
  }

  document.addEventListener('click', (ev) => {
    if (!clientDropdownEl || clientDropdownEl.classList.contains('hidden')) return;
    if (ev.target === clientInputEl || clientDropdownEl.contains(ev.target)) return;
    closeClientAutocomplete();
  });
  window.addEventListener('resize', positionClientDropdown);
  window.addEventListener('scroll', positionClientDropdown, true);
};
