import { fetchProformasOnce } from '../services/firebaseService.js';
import { cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import { getProformaExactTotal } from '../canvas/proformaEngine.js';
import { previewContract } from '../canvas/contractEngine.js';

export const openContractModal = () => {
  /* CONTRACT_SYNC_HOOK */
  fetchProformasOnce(true).then(() => { renderContractTable(); });

  document.getElementById('contractPreviewBox')?.classList.add('hidden');
  renderContractTable();
  document.getElementById('contractModal')?.classList.remove('hidden');
  callbacks.refreshIcons();
};

export const closeContractModal = () => {
  document.getElementById('contractModal')?.classList.add('hidden');
};

export const renderContractTable = () => {
  const tbody = document.getElementById('contractTableBody');
  if (!tbody) return;
  tbody.innerHTML = '';
  const c = state.companyConfig;
  const prefix = c.profPrefix || 'PF-';
  const sym = c.currencySymbol || 'S/';
  const defAdv = Number.isFinite(parseFloat(c.defaultAdvancePct)) ? parseFloat(c.defaultAdvancePct) : 50;

  const approvedList = state.proformasList.filter(
    (p) => p.status === 'Aprobado' || p.status === 'Terminado'
  );
  if (approvedList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-500 font-medium">No hay proformas en estado <strong>"Aprobado"</strong> o <strong>"Terminado"</strong>. Cambia el estado de una proforma y guárdala para generar su contrato.</td></tr>`;
    return;
  }

  approvedList.forEach((prof) => {
    const total = getProformaExactTotal(prof);
    const cleanRef = cleanProformaCode(prof.profNumber, prefix);
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition-colors';
    tr.innerHTML = `
      <td class="py-3 px-4 text-slate-500 font-medium whitespace-nowrap">${prof.date || '-'}</td>
      <td class="py-3 px-4 font-mono font-black text-brand-corp whitespace-nowrap">${prefix}${cleanRef}</td>
      <td class="py-3 px-4 font-semibold text-slate-800 truncate max-w-[180px]">${prof.clientName || 'Sin Nombre'}</td>
      <td class="py-3 px-4 text-right font-mono font-bold text-slate-700 whitespace-nowrap">${sym} ${total.toFixed(2)}</td>
      <td class="py-3 px-4 text-center">
        <div class="inline-flex items-center bg-slate-50 border border-slate-200 rounded-lg overflow-hidden">
          <input type="number" id="adv_${prof.id}" value="${defAdv}" min="0" max="100" class="w-14 bg-transparent px-2 py-1.5 text-center text-xs font-black text-brand-corp focus:outline-none">
          <span class="px-2 text-xs font-bold text-slate-400 bg-slate-100 border-l border-slate-200">%</span>
        </div>
      </td>
      <td class="py-3 px-4 text-right font-mono text-rose-600 font-black text-base whitespace-nowrap" id="pay_${prof.id}">
        ${sym} ${(total * (defAdv / 100)).toFixed(2)}
      </td>
      <td class="py-3 px-4 text-center whitespace-nowrap">
        <div class="flex items-center justify-center gap-1.5">
          <button onclick="window.previewContract('${prof.id}')" class="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 transition-all" title="Ver Vista Previa del Contrato">
            <i data-lucide="eye" class="w-3.5 h-3.5"></i> Ver
          </button>
          <button onclick="window.downloadContract('${prof.id}')" class="bg-gradient-to-r from-rose-500 to-red-600 hover:from-rose-600 hover:to-red-700 text-white px-3 py-1.5 rounded-xl shadow-md text-xs font-bold flex items-center gap-1.5 transition-all">
            <i data-lucide="file-signature" class="w-3.5 h-3.5"></i> PDF
          </button>
          <button type="button" onclick="window.sendContractWhatsApp('${prof.id}')" class="bg-gradient-to-r from-[#25D366] to-[#128C7E] text-white px-3 py-1.5 rounded-xl shadow-md text-xs font-bold flex items-center gap-1.5 transition-all">
            <i data-lucide="send" class="w-3.5 h-3.5"></i> WA
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);

    const advInput = tr.querySelector(`#adv_${prof.id}`);
    const payCell = tr.querySelector(`#pay_${prof.id}`);
    if (advInput && payCell) {
      advInput.addEventListener('input', (e) => {
        const pct = Math.min(100, Math.max(0, parseFloat(e.target.value) || 0));
        const toPay = total * (pct / 100);
        payCell.innerText = `${sym} ${toPay.toFixed(2)}`;
        if (
          state.lastPreviewedContractId === prof.id &&
          !document.getElementById('contractPreviewBox')?.classList.contains('hidden')
        ) {
          previewContract(prof.id);
        }
      });
    }
  });
  callbacks.refreshIcons();
};