import { cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import { getCalculatedTotals, generatePDF } from '../canvas/proformaEngine.js';
import { downloadContract } from '../canvas/contractEngine.js';

export const openWhatsAppChat = (rawPhone, mensaje) => {
  const cleaned = String(rawPhone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (!cleaned || cleaned.length < 7) return false;

  const countryCode = String(state.companyConfig?.waCountryCode || '51').replace(/\D/g, '') || '51';
  const num = cleaned.length <= 9 && !cleaned.startsWith(countryCode) ? countryCode + cleaned : cleaned;

  const waUrl = `https://api.whatsapp.com/send?phone=${num}&text=${encodeURIComponent(mensaje)}`;
  const popup = window.open(waUrl, '_blank', 'noopener,noreferrer');

  if (!popup || popup.closed || typeof popup.closed === 'undefined') {
    const link = document.createElement('a');
    link.href = waUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return true;
};

export const sendWhatsApp = (btn) => {
  try {
    const phoneInput = document.getElementById('f_clientPhone');
    const rawPhone = phoneInput ? phoneInput.value : '';
    const cleaned = rawPhone.replace(/\D/g, '').replace(/^0+/, '');
    if (!cleaned || cleaned.length < 7) {
      callbacks.showToast('Ingresa un número de celular válido del cliente.');
      if (phoneInput) phoneInput.focus();
      return;
    }

    const c = state.companyConfig || {};
    const cName = (document.getElementById('f_clientName')?.value || '').trim() || 'Estimado Cliente';
    const prefix = c.profPrefix || 'PF-';
    const pf = cleanProformaCode(document.getElementById('f_profNumber')?.value, prefix);
    const sym = c.currencySymbol || 'S/';
    const t = getCalculatedTotals().venta.toFixed(2);

    const mensaje = `Estimado(a) *${cName}*, reciba un cordial saludo de parte del equipo de *${c.companyName || c.appName}*.\n\nConforme a su requerimiento, le hacemos llegar adjunto en formato PDF nuestra cotización oficial *(N° ${prefix}${pf})* por una inversión de *${sym} ${t}*.\n\nQuedamos a su entera disposición para absolver cualquier consulta técnica o comercial. Agradecemos de antemano su confianza.`;

    openWhatsAppChat(cleaned, mensaje);
    callbacks.showToast('Abriendo WhatsApp y descargando el PDF para adjuntar...');

    setTimeout(() => {
      generatePDF(btn);
    }, 250);
  } catch (err) {
    console.error('Error en botón WhatsApp:', err);
    callbacks.showToast('No se pudo abrir WhatsApp. Verifica el número del cliente.');
  }
};

export const sendContractWhatsApp = (id) => {
  try {
    const prof = state.proformasList.find((p) => p.id === id);
    if (!prof) return;
    const c = state.companyConfig || {};
    const cleaned = String(prof.clientPhone || '').replace(/\D/g, '').replace(/^0+/, '');
    const prefix = c.profPrefix || 'PF-';
    const cleanRef = cleanProformaCode(prof.profNumber, prefix);

    if (!cleaned || cleaned.length < 7) {
      callbacks.showToast('Esta proforma no tiene un celular registrado. Descargando contrato PDF...');
      downloadContract(id);
      return;
    }

    const cName = prof.clientName && prof.clientName !== 'Sin Nombre' ? prof.clientName : 'Estimado Cliente';
    const text = `Estimado(a) *${cName}*, reciba un cordial saludo de parte de *${c.companyName || c.appName}*.\n\nAdjunto en formato PDF el *Contrato de Servicios* correspondiente a nuestra Proforma aprobada *(N° ${prefix}${cleanRef})* para su revisión y firma.`;

    openWhatsAppChat(cleaned, text);
    callbacks.showToast('Abriendo WhatsApp y descargando el contrato PDF...');

    setTimeout(() => {
      downloadContract(id);
    }, 250);
  } catch (err) {
    console.error('Error enviando contrato por WhatsApp:', err);
    callbacks.showToast('No se pudo abrir WhatsApp para el contrato.');
  }
};