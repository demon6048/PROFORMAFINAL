import { state, callbacks } from '../config/state.js';

export const updateClientDatalists = () => {
  const nameSet = new Set();
  const docSet = new Set();
  const phoneSet = new Set();
  state.localClientsDB = [];

  state.proformasList.forEach((p) => {
    const name = (p.clientName || '').trim().toUpperCase();
    const docVal = (p.clientDoc || '').trim().toUpperCase();
    const phone = (p.clientPhone || '').trim().toUpperCase();
    const address = (p.clientAddress || '').trim().toUpperCase();
    if (name && name !== 'SIN NOMBRE') {
      if (!nameSet.has(name) || !docSet.has(docVal)) {
        state.localClientsDB.push({ name, doc: docVal, phone, address });
        nameSet.add(name);
        if (docVal) docSet.add(docVal);
        if (phone) phoneSet.add(phone);
      }
    }
  });

  const renderDatalist = (id, set) => {
    const dl = document.getElementById(id);
    if (!dl) return;
    dl.innerHTML = '';
    set.forEach((val) => {
      const opt = document.createElement('option');
      opt.value = val;
      dl.appendChild(opt);
    });
  };

  renderDatalist('nameList', nameSet);
  renderDatalist('docList', docSet);
  renderDatalist('phoneList', phoneSet);
};

export const handleClientAutoFill = (sourceField) => {
  const nameInput = document.getElementById('f_clientName');
  const docInput = document.getElementById('f_clientDoc');
  const phoneInput = document.getElementById('f_clientPhone');
  const addressInput = document.getElementById('f_clientAddress');
  let match = null;

  if (sourceField === 'name' && nameInput.value) {
    match = state.localClientsDB.find((c) => c.name === nameInput.value.trim().toUpperCase());
  } else if (sourceField === 'doc' && docInput.value) {
    match = state.localClientsDB.find((c) => c.doc === docInput.value.trim().toUpperCase());
  } else if (sourceField === 'phone' && phoneInput.value) {
    match = state.localClientsDB.find((c) => c.phone === phoneInput.value.trim().toUpperCase());
  }

  if (match) {
    if (sourceField !== 'name' && match.name) nameInput.value = match.name;
    if (sourceField !== 'doc' && match.doc) docInput.value = match.doc;
    if (sourceField !== 'phone' && match.phone) phoneInput.value = match.phone;
    if (match.address && !addressInput.value) addressInput.value = match.address;
    callbacks.updatePreview();
  }
};

export const searchDocument = async () => {
  const docInput = document.getElementById('f_clientDoc');
  const docVal = docInput.value.trim();
  const btn = document.getElementById('btnSearchDoc');

  if (docVal.length !== 8 && docVal.length !== 11) {
    callbacks.showToast('Ingrese un DNI (8 dígitos) o RUC (11 dígitos).');
    return;
  }

  const originalHtml = btn.innerHTML;
  btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin text-white"></i>';
  btn.disabled = true;
  callbacks.refreshIcons();

  try {
    const apiUrl =
      docVal.length === 8
        ? `https://api.apis.net.pe/v1/dni?numero=${docVal}`
        : `https://api.apis.net.pe/v1/ruc?numero=${docVal}`;
    const proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(apiUrl)}`;
    const response = await fetch(proxyUrl);
    if (!response.ok) throw new Error('Fallo Proxy');
    const proxyData = await response.json();
    const data = JSON.parse(proxyData.contents);
    if (data.error || (!data.nombre && !data.razonSocial)) throw new Error('Sin datos');

    const nameInput = document.getElementById('f_clientName');
    const addressInput = document.getElementById('f_clientAddress');
    if (docVal.length === 8) {
      nameInput.value = (
        data.nombre || `${data.nombres} ${data.apellidoPaterno} ${data.apellidoMaterno}`
      )
        .trim()
        .toUpperCase();
      if (data.direccion) addressInput.value = data.direccion.toUpperCase();
    } else {
      nameInput.value = (data.nombre || data.razonSocial || '').trim().toUpperCase();
      addressInput.value = (data.direccion || '').trim().toUpperCase();
    }
    callbacks.updatePreview();
    btn.innerHTML = '<i data-lucide="check" class="w-4 h-4 text-emerald-300"></i>';
  } catch (_) {
    callbacks.showToast('No se encontró en RENIEC/SUNAT, puedes escribir el nombre manualmente.');
  } finally {
    callbacks.refreshIcons();
    setTimeout(() => {
      btn.innerHTML = originalHtml;
      btn.disabled = false;
      callbacks.refreshIcons();
    }, 1800);
  }
};