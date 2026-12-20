import { jsPDF } from 'jspdf';
import { PAGE_W, PAGE_H, cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import {
  getLayoutConfig,
  drawRoundedRect,
  wrapCanvasText,
  createHiDPICanvasPage
} from './canvasUtils.js';

export const getCalculatedTotals = () => {
  let totalCost = state.items.reduce((sum, item) => sum + item.qty * (item.cost || 0), 0);
  let totalVenta = state.items.reduce((sum, item) => sum + item.qty * (item.price || 0), 0);
  const mCost = document.getElementById('f_manualCost')?.value;
  const mTotal = document.getElementById('f_manualTotal')?.value;
  if (mCost && mCost.trim() !== '') totalCost = parseFloat(mCost) || 0;
  if (mTotal && mTotal.trim() !== '') totalVenta = parseFloat(mTotal) || 0;
  return { cost: totalCost, venta: totalVenta, ganancia: totalVenta - totalCost };
};

export const getProformaExactTotal = (prof) => {
  if (prof.manualTotal && String(prof.manualTotal).trim() !== '' && parseFloat(prof.manualTotal) > 0) {
    return parseFloat(prof.manualTotal);
  }
  if (prof.total && parseFloat(prof.total) > 0) {
    return parseFloat(prof.total);
  }
  if (Array.isArray(prof.items)) {
    return prof.items.reduce(
      (acc, it) => acc + (parseFloat(it.qty) || 0) * (parseFloat(it.price) || 0),
      0
    );
  }
  return 0;
};

export const adjustPreviewScale = () => {
  const wrapper = document.getElementById('preview-wrapper-section');
  const scaler = document.getElementById('preview-scaler');
  if (wrapper && scaler) {
    const availableWidth = wrapper.clientWidth - 40;
    let scale = availableWidth / PAGE_W;
    if (scale > 1) scale = 1;
    scaler.style.transform = `scale(${scale})`;
    const pagesCount = state.renderedCanvases.length || 1;
    const totalHeight = pagesCount * PAGE_H + (pagesCount - 1) * 32 + 48;
    scaler.style.height = `${totalHeight * scale}px`;
  }
};

export const updatePreview = () => {
  const wrapper = document.getElementById('proforma-pdf-wrapper');
  if (!wrapper) return;

  const c = state.companyConfig;
  const sym = c.currencySymbol || 'S/';
  const prefix = c.profPrefix || 'PF-';
  const taxRate = Number.isFinite(parseFloat(c.taxRate)) ? parseFloat(c.taxRate) : 18;
  const taxName = c.taxName || 'I.G.V.';
  const applyIgv = document.getElementById('cfg_igv') ? document.getElementById('cfg_igv').checked : false;
  const igvPill = document.getElementById('igvStatusPill');

  if (igvPill) {
    if (applyIgv) {
      igvPill.className = 'text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-blue-500/30 text-cyan-200 border border-cyan-400/40';
      igvPill.innerText = `Gravado (${taxRate}%)`;
    } else {
      igvPill.className = 'text-[10px] font-black uppercase px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30';
      igvPill.innerText = c.taxExemptLabel || 'Exonerado (0%)';
    }
  }

  wrapper.innerHTML = '';
  state.renderedCanvases = [];

  const cfg = getLayoutConfig();
  const contentX = cfg.leftPx;
  const contentW = PAGE_W - cfg.leftPx - cfg.rightPx;
  const maxBottomY = PAGE_H - cfg.bottomPx;

  const profNum = cleanProformaCode(document.getElementById('f_profNumber')?.value, prefix);
  const dateParts = (document.getElementById('f_date')?.value || '').split('-');
  const dateStr = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}` : '--/--/----';
  const clientName = document.getElementById('f_clientName')?.value || 'CLIENTE GENERAL';
  const clientDoc = document.getElementById('f_clientDoc')?.value || '--';
  const clientPhone = document.getElementById('f_clientPhone')?.value || '--';
  const clientAddress = document.getElementById('f_clientAddress')?.value || '--';

  const colDark = c.darkColor || '#090d16';
  const colPrimary = c.primaryColor || '#1e3a8a';
  const colAccent = c.accentColor || '#0284c7';

  const pages = [];
  let currentPageObj = createHiDPICanvasPage(cfg);
  pages.push(currentPageObj);
  let ctx = currentPageObj.ctx;
  let curY = cfg.topPx;

  // 1. CABECERA CORPORATIVA + TARJETA CLIENTE
  const drawHeaderAndClient = (context, startY) => {
    let y = startY;
    const headerH = 84;

    if (state.logoImgObj) {
      const maxLogoW = 198;
      const maxLogoH = 80;
      const ratio = Math.min(maxLogoW / state.logoImgObj.width, maxLogoH / state.logoImgObj.height);
      const lw = state.logoImgObj.width * ratio;
      const lh = state.logoImgObj.height * ratio;
      context.drawImage(state.logoImgObj, contentX, y + (headerH - lh) / 2, lw, lh);
    } else {
      drawRoundedRect(context, contentX, y + 12, 194, 60, 10);
      const logoGrad = context.createLinearGradient(contentX, y + 12, contentX + 194, y + 72);
      logoGrad.addColorStop(0, colDark);
      logoGrad.addColorStop(1, colPrimary);
      context.fillStyle = logoGrad;
      context.fill();

      context.fillStyle = '#ffffff';
      context.font = '900 15px "Orbitron", sans-serif';
      context.textBaseline = 'middle';
      context.textAlign = 'center';
      context.fillText((c.appName || 'TU EMPRESA').slice(0, 14), contentX + 97, y + 36);
      context.fillStyle = '#7dd3fc';
      context.font = '700 8px "Exo 2", sans-serif';
      context.fillText((c.companyName || '').slice(0, 26), contentX + 97, y + 54);
    }

    const divX = contentX + 206;
    const vGrad = context.createLinearGradient(divX, y + 8, divX, y + headerH - 8);
    vGrad.addColorStop(0, 'rgba(6, 182, 212, 0.1)');
    vGrad.addColorStop(0.5, colPrimary);
    vGrad.addColorStop(1, 'rgba(6, 182, 212, 0.1)');
    context.strokeStyle = vGrad;
    context.lineWidth = 1.8;
    context.beginPath();
    context.moveTo(divX, y + 8);
    context.lineTo(divX, y + headerH - 8);
    context.stroke();

    const infoX = contentX + 218;
    const infoMaxW = contentW - 218 - 186;
    const infoLines = [
      { label: 'RAZÓN SOCIAL:', val: ` ${c.companyName || '-'}` },
      { label: 'RUC:', val: ` ${c.companyRuc || '-'}   |   `, label2: 'CEL:', val2: ` ${c.companyPhone || '-'}` },
      { label: 'DIRECCIÓN:', val: ` ${c.companyAddress || '-'}` },
      { label: 'E-MAIL:', val: ` ${c.companyEmail || '-'}` }
    ];
    const lineSpacing = 16.5;
    const totalInfoH = infoLines.length * lineSpacing;
    let infoY = y + (headerH - totalInfoH) / 2 + lineSpacing / 2;

    context.textBaseline = 'middle';
    context.textAlign = 'left';
    infoLines.forEach((line) => {
      let cx = infoX;
      context.font = '900 10px "Exo 2", sans-serif';
      context.fillStyle = '#0f172a';
      context.fillText(line.label, cx, infoY);
      cx += context.measureText(line.label).width;

      context.font = '700 10px "Exo 2", sans-serif';
      context.fillStyle = '#1e293b';
      let valText = line.val;
      if (!line.label2) {
        while (context.measureText(valText).width > infoX + infoMaxW - cx && valText.length > 4) {
          valText = valText.slice(0, -1);
        }
      }
      context.fillText(valText, cx, infoY);
      cx += context.measureText(valText).width;

      if (line.label2) {
        context.font = '900 10px "Exo 2", sans-serif';
        context.fillStyle = '#0f172a';
        context.fillText(line.label2, cx, infoY);
        cx += context.measureText(line.label2).width;

        context.font = '700 10px "Exo 2", sans-serif';
        context.fillStyle = '#1e293b';
        context.fillText(line.val2, cx, infoY);
      }
      infoY += lineSpacing;
    });

    const badgeW = 176;
    const badgeH = 56;
    const badgeX = contentX + contentW - badgeW;
    const badgeY = y + 4;

    context.save();
    context.shadowColor = 'rgba(15, 23, 42, 0.25)';
    context.shadowBlur = 12;
    context.shadowOffsetY = 4;
    const bGrad = context.createLinearGradient(badgeX, badgeY, badgeX + badgeW, badgeY + badgeH);
    bGrad.addColorStop(0, colDark);
    bGrad.addColorStop(0.5, colPrimary);
    bGrad.addColorStop(1, colAccent);
    drawRoundedRect(context, badgeX, badgeY, badgeW, badgeH, 10);
    context.fillStyle = bGrad;
    context.fill();
    context.restore();

    drawRoundedRect(context, badgeX, badgeY, badgeW, badgeH, 10);
    context.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    context.lineWidth = 1.2;
    context.stroke();

    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = '#ffffff';
    context.font = '900 13.5px "Orbitron", sans-serif';
    context.fillText('PROFORMA', badgeX + badgeW / 2, badgeY + 20);

    context.fillStyle = '#bae6fd';
    context.font = '800 13px "JetBrains Mono", monospace';
    context.fillText(`N° ${prefix}${profNum}`, badgeX + badgeW / 2, badgeY + 40);

    context.textAlign = 'right';
    context.fillStyle = '#334155';
    context.font = '800 10px "Exo 2", sans-serif';
    context.fillText(`FECHA: ${dateStr}`, badgeX + badgeW - 2, badgeY + badgeH + 13);

    y += headerH + 12;

    const clientBoxH = 46;
    context.save();
    context.shadowColor = 'rgba(15, 23, 42, 0.07)';
    context.shadowBlur = 10;
    context.shadowOffsetY = 3;
    drawRoundedRect(context, contentX, y, contentW, clientBoxH, 9);
    context.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, cfg.glassOpacity + 0.12)})`;
    context.fill();
    context.restore();

    drawRoundedRect(context, contentX, y, contentW, clientBoxH, 9);
    context.strokeStyle = 'rgba(59, 130, 246, 0.32)';
    context.lineWidth = 1.1;
    context.stroke();

    context.save();
    drawRoundedRect(context, contentX, y, 5, clientBoxH, 3);
    const cAccent = context.createLinearGradient(contentX, y, contentX, y + clientBoxH);
    cAccent.addColorStop(0, colPrimary);
    cAccent.addColorStop(1, colAccent);
    context.fillStyle = cAccent;
    context.fill();
    context.restore();

    const col1W = contentW * 0.44;
    const col2W = contentW * 0.28;

    context.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(contentX + col1W, y + 8);
    context.lineTo(contentX + col1W, y + clientBoxH - 8);
    context.moveTo(contentX + col1W + col2W, y + 8);
    context.lineTo(contentX + col1W + col2W, y + clientBoxH - 8);
    context.stroke();

    context.textAlign = 'left';
    context.textBaseline = 'middle';

    context.fillStyle = colAccent;
    context.font = '800 8.5px "Orbitron", sans-serif';
    context.fillText('DESTINATARIO', contentX + 14, y + 14);

    context.fillStyle = '#020617';
    context.font = '800 12px "Exo 2", sans-serif';
    let dispName = clientName;
    while (context.measureText(dispName).width > col1W - 24 && dispName.length > 5) {
      dispName = dispName.slice(0, -1);
    }
    context.fillText(dispName, contentX + 14, y + 31);

    const c2X = contentX + col1W + 12;
    context.fillStyle = '#475569';
    context.font = '800 8.5px "Orbitron", sans-serif';
    context.fillText('DNI / RUC   |   TELÉFONO', c2X, y + 14);

    context.fillStyle = '#020617';
    context.font = '700 11px "JetBrains Mono", monospace';
    context.fillText(`${clientDoc}  |  ${clientPhone}`, c2X, y + 31);

    const c3X = contentX + col1W + col2W + 12;
    const col3MaxW = contentW - col1W - col2W - 20;
    context.fillStyle = '#475569';
    context.font = '800 8.5px "Orbitron", sans-serif';
    context.fillText('DIRECCIÓN', c3X, y + 14);

    context.fillStyle = '#020617';
    context.font = '700 10.5px "Exo 2", sans-serif';
    let dispAddr = clientAddress;
    while (context.measureText(dispAddr).width > col3MaxW && dispAddr.length > 5) {
      dispAddr = dispAddr.slice(0, -1);
    }
    context.fillText(dispAddr, c3X, y + 31);

    return y + clientBoxH + 14;
  };

  // 2. CABECERA DE TABLA
  const drawTableHeader = (context, startY) => {
    const thH = 30;
    context.save();
    context.shadowColor = 'rgba(15, 23, 42, 0.15)';
    context.shadowBlur = 8;
    context.shadowOffsetY = 2;
    const tGrad = context.createLinearGradient(contentX, startY, contentX + contentW, startY);
    tGrad.addColorStop(0, colDark);
    tGrad.addColorStop(0.5, colPrimary);
    tGrad.addColorStop(1, colAccent);

    drawRoundedRect(context, contentX, startY, contentW, thH, 7);
    context.fillStyle = tGrad;
    context.fill();
    context.restore();

    context.strokeStyle = colAccent;
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(contentX + 6, startY + thH);
    context.lineTo(contentX + contentW - 6, startY + thH);
    context.stroke();

    context.fillStyle = '#ffffff';
    context.font = '800 9.5px "Orbitron", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    const midY = startY + thH / 2;

    if (state.viewMode === 'detalle') {
      const wCant = contentW * 0.10;
      const wDesc = contentW * 0.56;
      const wUnit = contentW * 0.17;
      const wImp = contentW * 0.17;

      context.fillText('CANT', contentX + wCant / 2, midY);
      context.fillText('DESCRIPCIÓN DEL ARTÍCULO', contentX + wCant + wDesc / 2, midY);
      context.fillText('P. UNIT', contentX + wCant + wDesc + wUnit / 2, midY);
      context.fillText('IMPORTE', contentX + wCant + wDesc + wUnit + wImp / 2, midY);
    } else {
      const wCant = contentW * 0.10;
      const wDesc = contentW * 0.70;
      const wImp = contentW * 0.20;

      context.fillText('CANT', contentX + wCant / 2, midY);
      context.fillText('DESCRIPCIÓN DEL ARTÍCULO', contentX + wCant + wDesc / 2, midY);
      context.fillText('IMPORTE', contentX + wCant + wDesc + wImp / 2, midY);
    }

    return startY + thH + 4;
  };

  curY = drawHeaderAndClient(ctx, curY);
  curY = drawTableHeader(ctx, curY);

  // 3. FILAS DE PRODUCTOS
  const footerReservedH = 154;

  if (state.viewMode === 'detalle') {
    const wCant = contentW * 0.10;
    const wDesc = contentW * 0.56;
    const wUnit = contentW * 0.17;
    const wImp = contentW * 0.17;

    state.items.forEach((item, index) => {
      const rowTotal = (item.qty || 0) * (item.price || 0);
      ctx.font = '700 10.5px "Exo 2", sans-serif';
      const descLines = wrapCanvasText(ctx, item.desc || '-', wDesc - 20);
      const lineH = 14;
      const rowH = Math.max(28, descLines.length * lineH + 12);

      if (curY + rowH > maxBottomY - 20) {
        currentPageObj = createHiDPICanvasPage(cfg);
        pages.push(currentPageObj);
        ctx = currentPageObj.ctx;
        curY = cfg.topPx;
        curY = drawTableHeader(ctx, curY);
      }

      const rowAlpha = index % 2 === 0 ? cfg.glassOpacity : Math.max(0.25, cfg.glassOpacity - 0.15);
      drawRoundedRect(ctx, contentX, curY, contentW, rowH - 2, 6);
      ctx.fillStyle =
        index % 2 === 0
          ? `rgba(255, 255, 255, ${rowAlpha})`
          : `rgba(224, 242, 254, ${rowAlpha})`;
      ctx.fill();

      const lineGrad = ctx.createLinearGradient(contentX, curY + rowH - 2, contentX + contentW, curY + rowH - 2);
      lineGrad.addColorStop(0, 'rgba(59, 130, 246, 0.25)');
      lineGrad.addColorStop(0.5, 'rgba(148, 163, 184, 0.35)');
      lineGrad.addColorStop(1, 'rgba(6, 182, 212, 0.25)');
      ctx.strokeStyle = lineGrad;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(contentX + 8, curY + rowH - 2);
      ctx.lineTo(contentX + contentW - 8, curY + rowH - 2);
      ctx.stroke();

      const rowMidY = curY + (rowH - 2) / 2;

      const pillW = 34;
      const pillH = 19;
      const pillX = contentX + (wCant - pillW) / 2;
      const pillY = rowMidY - pillH / 2;
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 5);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.35)';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = colPrimary;
      ctx.font = '800 11px "JetBrains Mono", monospace';
      ctx.fillText(String(item.qty || 1), contentX + wCant / 2, rowMidY);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 10.5px "Exo 2", sans-serif';
      const totalTextH = descLines.length * lineH;
      let textY = curY + (rowH - 2 - totalTextH) / 2 + lineH / 2;
      descLines.forEach((line) => {
        ctx.fillText(line, contentX + wCant + 10, textY);
        textY += lineH;
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = '#334155';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      if (item.price > 0) {
        ctx.fillText(`${sym} ${item.price.toFixed(2)}`, contentX + wCant + wDesc + wUnit / 2, rowMidY);
      }

      ctx.fillStyle = '#020617';
      ctx.font = '800 11px "JetBrains Mono", monospace';
      if (rowTotal > 0) {
        ctx.fillText(`${sym} ${rowTotal.toFixed(2)}`, contentX + wCant + wDesc + wUnit + wImp / 2, rowMidY);
      }

      curY += rowH;
    });
  } else {
    const wCant = contentW * 0.10;
    const wDesc = contentW * 0.70;
    const wImp = contentW * 0.20;
    const totals = getCalculatedTotals();

    ctx.font = '700 11px "Exo 2", sans-serif';
    const genDesc = document.getElementById('f_generalDesc')?.value || 'EQUIPO TECNOLÓGICO';
    const descLines = wrapCanvasText(ctx, genDesc, wDesc - 24);
    const lineH = 16;
    const rowH = Math.max(42, descLines.length * lineH + 18);

    drawRoundedRect(ctx, contentX, curY, contentW, rowH, 8);
    ctx.fillStyle = `rgba(255, 255, 255, ${cfg.glassOpacity})`;
    ctx.fill();
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();

    const rowMidY = curY + rowH / 2;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colPrimary;
    ctx.font = '800 12px "JetBrains Mono", monospace';
    ctx.fillText('1', contentX + wCant / 2, rowMidY);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 11px "Exo 2", sans-serif';
    const totalTextH = descLines.length * lineH;
    let textY = curY + (rowH - totalTextH) / 2 + lineH / 2;
    descLines.forEach((line) => {
      ctx.fillText(line, contentX + wCant + 12, textY);
      textY += lineH;
    });

    ctx.textAlign = 'center';
    ctx.fillStyle = '#020617';
    ctx.font = '800 12px "JetBrains Mono", monospace';
    ctx.fillText(`${sym} ${totals.venta.toFixed(2)}`, contentX + wCant + wDesc + wImp / 2, rowMidY);

    curY += rowH;
  }

  // 4. PIE DE PÁGINA (CUENTAS, BILLETERA, CONDICIONES Y TOTALES)
  if (curY + footerReservedH > maxBottomY) {
    currentPageObj = createHiDPICanvasPage(cfg);
    pages.push(currentPageObj);
    ctx = currentPageObj.ctx;
    curY = cfg.topPx + 10;
  } else {
    curY += 16;
  }

  const totals = getCalculatedTotals();
  let subtotalStr, igvStr, totalStr, igvLabel;
  if (applyIgv && taxRate > 0) {
    const sub = totals.venta / (1 + taxRate / 100);
    const igv = totals.venta - sub;
    subtotalStr = sub.toFixed(2);
    igvStr = igv.toFixed(2);
    totalStr = totals.venta.toFixed(2);
    igvLabel = `${taxName} (${taxRate}%)`;
  } else {
    subtotalStr = totals.venta.toFixed(2);
    igvStr = '0.00';
    totalStr = totals.venta.toFixed(2);
    igvLabel = c.taxExemptLabel || 'EXONERADO (0%)';
  }

  const leftPanelW = contentW * 0.62;
  const totalsW = contentW * 0.35;
  const totalsX = contentX + contentW - totalsW;
  const hasBank2 = Boolean((c.bankLine2 || '').trim());
  const cardH = hasBank2 ? 114 : 104;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.06)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  drawRoundedRect(ctx, contentX, curY, leftPanelW, cardH, 9);
  ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.92, cfg.glassOpacity + 0.08)})`;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, contentX, curY, leftPanelW, cardH, 9);
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let fY = curY + 13;
  const infoPadX = contentX + 12;
  const yapeDivX = contentX + leftPanelW - 118;
  const bankMaxW = yapeDivX - infoPadX - 8;

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  ctx.fillStyle = colPrimary;
  ctx.font = '800 9px "Orbitron", sans-serif';
  ctx.fillText('CUENTAS BANCARIAS', infoPadX, fY);
  fY += 12.5;

  const fitText = (str, maxW) => {
    let s = String(str || '');
    while (ctx.measureText(s).width > maxW && s.length > 5) s = s.slice(0, -1);
    return s;
  };

  ctx.fillStyle = '#020617';
  ctx.font = '700 9px "Exo 2", sans-serif';
  ctx.fillText(fitText(`TITULAR: ${c.bankHolder || c.companyName || '-'}`, bankMaxW), infoPadX, fY);
  fY += 12;
  if (c.bankLine1) {
    ctx.fillText(fitText(c.bankLine1, bankMaxW), infoPadX, fY);
    fY += 12;
  }
  if (hasBank2) {
    ctx.fillText(fitText(c.bankLine2, bankMaxW), infoPadX, fY);
    fY += 12;
  }
  fY += 3;

  const garantia = document.getElementById('f_obsGarantia')?.value || '-';
  const entrega = document.getElementById('f_obsEntrega')?.value || '-';
  const validez = document.getElementById('f_obsValidez')?.value || '-';
  const notas = (document.getElementById('f_obsNotas')?.value || '').trim();

  ctx.fillStyle = '#020617';
  ctx.font = '800 8.8px "Exo 2", sans-serif';
  ctx.fillText(fitText(`GARANTÍA: ${garantia}`, bankMaxW), infoPadX, fY);
  fY += 11.8;
  ctx.fillText(fitText(`ENTREGA: ${entrega}`, bankMaxW), infoPadX, fY);
  fY += 11.8;
  ctx.fillText(fitText(`VALIDEZ: ${validez}`, bankMaxW), infoPadX, fY);
  if (notas) {
    fY += 11.8;
    ctx.fillStyle = colPrimary;
    ctx.fillText(fitText(`NOTA: ${notas}`, bankMaxW), infoPadX, fY);
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  ctx.beginPath();
  ctx.moveTo(yapeDivX, curY + 12);
  ctx.lineTo(yapeDivX, curY + cardH - 12);
  ctx.stroke();

  const yapeCenterX = yapeDivX + (contentX + leftPanelW - yapeDivX) / 2;
  const yapeBoxW = 84;
  const yapeBoxH = 24;
  const yapeBoxX = yapeCenterX - yapeBoxW / 2;
  const yapeBoxY = curY + cardH / 2 - 22;

  const yGrad = ctx.createLinearGradient(yapeBoxX, yapeBoxY, yapeBoxX + yapeBoxW, yapeBoxY + yapeBoxH);
  yGrad.addColorStop(0, '#581c87');
  yGrad.addColorStop(1, '#9333ea');
  drawRoundedRect(ctx, yapeBoxX, yapeBoxY, yapeBoxW, yapeBoxH, 12);
  ctx.fillStyle = yGrad;
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 9.5px "Orbitron", sans-serif';
  ctx.fillText((c.walletLabel || 'YAPE').slice(0, 10), yapeCenterX, yapeBoxY + yapeBoxH / 2);

  const yapeNum = document.getElementById('f_yape')?.value || c.walletDefaultNumber || '';
  ctx.fillStyle = '#020617';
  ctx.font = '800 12.2px "JetBrains Mono", monospace';
  ctx.fillText(yapeNum, yapeCenterX, yapeBoxY + yapeBoxH + 18);

  const row1H = Math.round(cardH * 0.30);
  const row2H = Math.round(cardH * 0.30);
  const row3H = cardH - row1H - row2H;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  drawRoundedRect(ctx, totalsX, curY, totalsW, cardH, 9);
  ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.95, cfg.glassOpacity + 0.15)})`;
  ctx.fill();
  ctx.restore();

  drawRoundedRect(ctx, totalsX, curY, totalsW, cardH, 9);
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(totalsX + 12, curY + row1H);
  ctx.lineTo(totalsX + totalsW - 12, curY + row1H);
  ctx.stroke();

  const r1MidY = curY + row1H / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#475569';
  ctx.font = '800 9.2px "Orbitron", sans-serif';
  ctx.fillText('SUBTOTAL', totalsX + 13, r1MidY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 11.2px "JetBrains Mono", monospace';
  ctx.fillText(`${sym} ${subtotalStr}`, totalsX + totalsW - 13, r1MidY);

  const r2MidY = curY + row1H + row2H / 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '800 8.5px "Orbitron", sans-serif';
  ctx.fillText(igvLabel, totalsX + 13, r2MidY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 11.2px "JetBrains Mono", monospace';
  ctx.fillText(`${sym} ${igvStr}`, totalsX + totalsW - 13, r2MidY);

  const r3Y = curY + row1H + row2H;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(totalsX, r3Y);
  ctx.lineTo(totalsX + totalsW, r3Y);
  ctx.lineTo(totalsX + totalsW, r3Y + row3H - 9);
  ctx.quadraticCurveTo(totalsX + totalsW, r3Y + row3H, totalsX + totalsW - 9, r3Y + row3H);
  ctx.lineTo(totalsX + 9, r3Y + row3H);
  ctx.quadraticCurveTo(totalsX, r3Y + row3H, totalsX, r3Y + row3H - 9);
  ctx.closePath();

  const totGrad = ctx.createLinearGradient(totalsX, r3Y, totalsX + totalsW, r3Y);
  totGrad.addColorStop(0, colDark);
  totGrad.addColorStop(0.5, colPrimary);
  totGrad.addColorStop(1, colAccent);
  ctx.fillStyle = totGrad;
  ctx.fill();
  ctx.restore();

  const r3MidY = r3Y + row3H / 2;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#7dd3fc';
  ctx.font = '900 10.5px "Orbitron", sans-serif';
  ctx.fillText('TOTAL', totalsX + 13, r3MidY);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 14.5px "JetBrains Mono", monospace';
  ctx.fillText(`${sym} ${totalStr}`, totalsX + totalsW - 13, r3MidY);

  const thanksY = curY + cardH + 22;
  ctx.textAlign = 'center';
  ctx.fillStyle = colPrimary;
  ctx.font = 'italic 700 11.5px "Exo 2", sans-serif';
  ctx.fillText(c.footerThankYou || '¡Gracias por su preferencia!', PAGE_W / 2, thanksY);

  // 5. PÁGINAS DE IMÁGENES / ANEXOS
  if (state.proformaImageObjects && state.proformaImageObjects.length > 0) {
    for (let i = 0; i < state.proformaImageObjects.length; i += 2) {
      const imgPage = createHiDPICanvasPage(cfg);
      pages.push(imgPage);
      const ic = imgPage.ctx;
      let iy = cfg.topPx;

      if (state.logoImgObj) {
        const r = Math.min(140 / state.logoImgObj.width, 50 / state.logoImgObj.height);
        ic.drawImage(state.logoImgObj, contentX, iy, state.logoImgObj.width * r, state.logoImgObj.height * r);
      }
      ic.textAlign = 'center';
      ic.textBaseline = 'middle';
      ic.fillStyle = '#0f172a';
      ic.font = '900 15px "Orbitron", sans-serif';
      ic.fillText('ANEXOS - EVIDENCIAS E IMÁGENES', PAGE_W / 2, iy + 25);

      ic.textAlign = 'right';
      ic.fillStyle = colPrimary;
      ic.font = '800 11px "JetBrains Mono", monospace';
      ic.fillText(`REF: ${prefix}${profNum}`, contentX + contentW, iy + 25);

      iy += 60;
      const availH = maxBottomY - iy;
      const slotH = (availH - 20) / 2;

      for (let j = 0; j < 2; j++) {
        const imgObj = state.proformaImageObjects[i + j];
        if (!imgObj) break;
        const boxY = iy + j * (slotH + 20);
        drawRoundedRect(ic, contentX, boxY, contentW, slotH, 10);
        ic.fillStyle = `rgba(248, 250, 252, ${cfg.glassOpacity})`;
        ic.fill();
        ic.strokeStyle = '#cbd5e1';
        ic.lineWidth = 1;
        ic.stroke();

        const pad = 14;
        const maxW = contentW - pad * 2;
        const maxH = slotH - pad * 2;
        const ratio = Math.min(maxW / imgObj.width, maxH / imgObj.height);
        const dw = imgObj.width * ratio;
        const dh = imgObj.height * ratio;
        ic.drawImage(imgObj, contentX + (contentW - dw) / 2, boxY + (slotH - dh) / 2, dw, dh);
      }
    }
  }

  pages.forEach((p) => {
    wrapper.appendChild(p.card);
    state.renderedCanvases.push(p.canvas);
  });

  const badge = document.getElementById('pageCountBadge');
  if (badge) badge.innerText = `${pages.length} ${pages.length === 1 ? 'Hoja A4' : 'Hojas A4'}`;

  adjustPreviewScale();
  callbacks.refreshIcons();
};

export const generatePDF = async (btn) => {
  updatePreview();
  if (!state.renderedCanvases || state.renderedCanvases.length === 0) return;

  const originalText = btn ? btn.innerHTML : '';
  if (btn) {
    btn.innerHTML = '<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i> Generando...';
    btn.disabled = true;
    callbacks.refreshIcons();
  }

  try {
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

    state.renderedCanvases.forEach((canvas, idx) => {
      if (idx > 0) pdf.addPage('a4', 'portrait');
      const imgData = canvas.toDataURL('image/jpeg', 0.98);
      pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297);
    });

    const prefix = state.companyConfig.profPrefix || 'PF-';
    const profNum = cleanProformaCode(document.getElementById('f_profNumber')?.value, prefix);
    const safeBrand = (state.companyConfig.appName || 'Proforma').replace(/[^a-zA-Z0-9]/g, '_');
    pdf.save(`Proforma_${safeBrand}_${prefix}${profNum}.pdf`);
    callbacks.showToast('PDF generado con éxito.');
  } catch (err) {
    console.error('Error PDF:', err);
    callbacks.showToast('Hubo un error al exportar el PDF.');
  } finally {
    if (btn) {
      btn.innerHTML = originalText;
      btn.disabled = false;
      callbacks.refreshIcons();
    }
  }
};