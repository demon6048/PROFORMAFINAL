import { jsPDF } from 'jspdf';
import { PAGE_W, PAGE_H, RENDER_SCALE, cleanProformaCode } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import { drawRoundedRect, wrapCanvasText } from './canvasUtils.js';
import { getProformaExactTotal } from './proformaEngine.js';

function drawContractRichParagraph(ctx, segments, startX, startY, maxWidth, lineHeight, fontSize) {
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  const tokens = [];
  segments.forEach((seg) => {
    const words = String(seg.text || '').split(/\s+/).filter(Boolean);
    words.forEach((w) => tokens.push({ word: w, bold: !!seg.bold }));
  });

  const lines = [];
  let currentLine = [];
  let currentWidth = 0;

  tokens.forEach((tk) => {
    ctx.font = `${tk.bold ? '800' : '500'} ${fontSize}px "Exo 2", sans-serif`;
    const wordW = ctx.measureText(tk.word).width;
    const spaceW = currentLine.length > 0 ? ctx.measureText(' ').width : 0;

    if (currentLine.length > 0 && currentWidth + spaceW + wordW > maxWidth) {
      lines.push(currentLine);
      currentLine = [tk];
      currentWidth = wordW;
    } else {
      currentLine.push(tk);
      currentWidth += spaceW + wordW;
    }
  });
  if (currentLine.length > 0) lines.push(currentLine);

  let curY = startY;
  lines.forEach((lineTokens, lineIdx) => {
    const isLastLine = lineIdx === lines.length - 1;
    let wordsTotalW = 0;
    lineTokens.forEach((tk) => {
      ctx.font = `${tk.bold ? '800' : '500'} ${fontSize}px "Exo 2", sans-serif`;
      wordsTotalW += ctx.measureText(tk.word).width;
    });

    const gaps = lineTokens.length - 1;
    const defaultSpace = fontSize * 0.28;
    const justifySpace =
      !isLastLine && gaps > 0 && (maxWidth - wordsTotalW) / gaps <= fontSize * 1.15
        ? (maxWidth - wordsTotalW) / gaps
        : defaultSpace;

    let curX = startX;
    lineTokens.forEach((tk, i) => {
      ctx.font = `${tk.bold ? '800' : '500'} ${fontSize}px "Exo 2", sans-serif`;
      ctx.fillStyle = tk.bold ? '#0f172a' : '#334155';
      ctx.textAlign = 'left';
      ctx.fillText(tk.word, curX, curY);
      curX += ctx.measureText(tk.word).width + (i < gaps ? justifySpace : 0);
    });

    curY += lineHeight;
  });

  ctx.restore();
  return curY;
}

export const buildContractCanvas = (id, targetCanvas = null) => {
  const prof = state.proformasList.find((p) => p.id === id);
  if (!prof) return null;

  const c = state.companyConfig;
  const sym = c.currencySymbol || 'S/';
  const curName = c.currencyName || 'Soles';
  const prefix = c.profPrefix || 'PF-';
  const colDark = c.darkColor || '#090d16';
  const colPrimary = c.primaryColor || '#1e3a8a';
  const colAccent = c.accentColor || '#0284c7';

  const defAdv = Number.isFinite(parseFloat(c.defaultAdvancePct)) ? parseFloat(c.defaultAdvancePct) : 50;
  const advInput = document.getElementById(`adv_${id}`);
  const advPct = advInput ? Math.min(100, Math.max(0, parseFloat(advInput.value) || defAdv)) : defAdv;
  const saldoPct = Math.max(0, 100 - advPct);
  const total = getProformaExactTotal(prof);
  const adelanto = total * (advPct / 100);
  const saldo = total - adelanto;

  const cName =
    prof.clientName && prof.clientName !== 'Sin Nombre' && prof.clientName !== 'SIN NOMBRE'
      ? prof.clientName.toUpperCase()
      : '___________________________';
  const cDoc = prof.clientDoc ? prof.clientDoc : '________________';
  const cPhone = prof.clientPhone ? prof.clientPhone : '--';
  const cAddr = prof.clientAddress ? prof.clientAddress.toUpperCase() : 'NO ESPECIFICADA';
  const cleanRef = cleanProformaCode(prof.profNumber, prefix);
  const dateParts = (prof.date || '').split('-');
  const monthsEs = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
  ];
  const dateStr = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}` : prof.date || '--/--/----';
  const longDateStr =
    dateParts.length === 3
      ? `${parseInt(dateParts[2], 10)} de ${monthsEs[Math.max(0, parseInt(dateParts[1], 10) - 1)] || ''} de ${dateParts[0]}`
      : dateStr;

  const canvas = targetCanvas || document.createElement('canvas');
  canvas.width = PAGE_W * RENDER_SCALE;
  canvas.height = PAGE_H * RENDER_SCALE;
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(RENDER_SCALE, RENDER_SCALE);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  const topBarGrad = ctx.createLinearGradient(0, 0, PAGE_W, 0);
  topBarGrad.addColorStop(0, colDark);
  topBarGrad.addColorStop(0.55, colPrimary);
  topBarGrad.addColorStop(1, colAccent);
  ctx.fillStyle = topBarGrad;
  ctx.fillRect(0, 0, PAGE_W, 9);

  const mX = 58;
  const mW = PAGE_W - mX * 2;
  let y = 34;

  // 1. CABECERA EJECUTIVA
  const headH = 68;
  if (state.logoImgObj) {
    const r = Math.min(185 / state.logoImgObj.width, 64 / state.logoImgObj.height);
    const lw = state.logoImgObj.width * r;
    const lh = state.logoImgObj.height * r;
    ctx.drawImage(state.logoImgObj, mX, y + (headH - lh) / 2, lw, lh);
  } else {
    drawRoundedRect(ctx, mX, y + 8, 178, 52, 8);
    ctx.fillStyle = topBarGrad;
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 14px "Orbitron", sans-serif';
    ctx.fillText((c.appName || 'EMPRESA').slice(0, 14), mX + 89, y + 29);
    ctx.fillStyle = '#bae6fd';
    ctx.font = '700 7.8px "Exo 2", sans-serif';
    ctx.fillText(`RUC: ${c.companyRuc || '-'}`, mX + 89, y + 46);
  }

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colDark;
  ctx.font = '900 13.5px "Orbitron", sans-serif';
  const titleLines = wrapCanvasText(
    ctx,
    c.contractTitle || 'CONTRATO DE COMPRAVENTA Y PRESTACIÓN DE SERVICIOS',
    mW - 210
  );
  let ty = y + 4;
  titleLines.slice(0, 2).forEach((line) => {
    ctx.fillText(line, mX + mW, ty);
    ty += 17;
  });

  const refPillText = `REF: ${prefix}${cleanRef}   |   FECHA: ${dateStr}`;
  ctx.font = '800 10.5px "JetBrains Mono", monospace';
  const pillW = ctx.measureText(refPillText).width + 22;
  const pillX = mX + mW - pillW;
  const pillY = ty + 4;
  drawRoundedRect(ctx, pillX, pillY, pillW, 22, 6);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();
  ctx.strokeStyle = colAccent;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colPrimary;
  ctx.fillText(refPillText, pillX + pillW / 2, pillY + 11);

  y += headH + 10;

  ctx.strokeStyle = colPrimary;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(mX, y);
  ctx.lineTo(mX + mW, y);
  ctx.stroke();
  y += 14;

  // 2. LAS PARTES
  const boxGap = 14;
  const halfW = (mW - boxGap) / 2;
  const partyH = 74;

  const drawPartyCard = (bx, by, bw, bh, roleTitle, nameVal, line2, line3, barColor) => {
    drawRoundedRect(ctx, bx, by, bw, bh, 8);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.stroke();

    drawRoundedRect(ctx, bx, by, 4.5, bh, 3);
    ctx.fillStyle = barColor;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = barColor;
    ctx.font = '900 8.5px "Orbitron", sans-serif';
    ctx.fillText(roleTitle, bx + 12, by + 9);

    const clipTxt = (txt, maxW) => {
      let s = String(txt || '-');
      while (ctx.measureText(s).width > maxW && s.length > 5) s = s.slice(0, -1);
      return s;
    };

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 10.5px "Exo 2", sans-serif';
    ctx.fillText(clipTxt(nameVal, bw - 22), bx + 12, by + 23);

    ctx.fillStyle = '#334155';
    ctx.font = '600 9.2px "Exo 2", sans-serif';
    ctx.fillText(clipTxt(line2, bw - 22), bx + 12, by + 39);
    ctx.fillText(clipTxt(line3, bw - 22), bx + 12, by + 53);
  };

  drawPartyCard(
    mX, y, halfW, partyH,
    'EL PROVEEDOR',
    c.companyName || 'TU EMPRESA',
    `RUC: ${c.companyRuc || '-'}  |  TEL: ${c.companyPhone || '-'}`,
    `DOMICILIO: ${c.companyAddress || '-'}`,
    colPrimary
  );

  drawPartyCard(
    mX + halfW + boxGap, y, halfW, partyH,
    'EL CLIENTE',
    cName,
    `DNI/RUC: ${cDoc}  |  TEL: ${cPhone}`,
    `DIRECCIÓN: ${cAddr}`,
    colAccent
  );

  y += partyH + 12;

  // 3. RESUMEN FINANCIERO
  const finH = 48;
  const finColW = mW / 3;
  drawRoundedRect(ctx, mX, y, mW, finH, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = colPrimary;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.fillStyle = 'rgba(2, 132, 199, 0.08)';
  ctx.fillRect(mX + finColW, y + 1, finColW, finH - 2);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(mX + finColW, y + 8);
  ctx.lineTo(mX + finColW, y + finH - 8);
  ctx.moveTo(mX + finColW * 2, y + 8);
  ctx.lineTo(mX + finColW * 2, y + finH - 8);
  ctx.stroke();

  const drawFinCell = (cx, label, valText, valColor) => {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#475569';
    ctx.font = '800 8px "Orbitron", sans-serif';
    ctx.fillText(label, cx, y + 15);
    ctx.fillStyle = valColor;
    ctx.font = '800 13.5px "JetBrains Mono", monospace';
    ctx.fillText(valText, cx, y + 33);
  };

  drawFinCell(mX + finColW * 0.5, 'MONTO TOTAL ACORDADO', `${sym} ${total.toFixed(2)}`, '#0f172a');
  drawFinCell(mX + finColW * 1.5, `ADELANTO A LA FIRMA (${advPct}%)`, `${sym} ${adelanto.toFixed(2)}`, colPrimary);
  drawFinCell(mX + finColW * 2.5, `SALDO CONTRA ENTREGA (${saldoPct}%)`, `${sym} ${saldo.toFixed(2)}`, '#0f766e');

  y += finH + 16;

  const drawClauseHeader = (numStr, titleStr, posY) => {
    drawRoundedRect(ctx, mX, posY, 22, 16, 4);
    ctx.fillStyle = colPrimary;
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 8.5px "Orbitron", sans-serif';
    ctx.fillText(numStr, mX + 11, posY + 8.5);

    ctx.textAlign = 'left';
    ctx.fillStyle = colDark;
    ctx.font = '900 10.5px "Exo 2", sans-serif';
    ctx.fillText(titleStr, mX + 29, posY + 8.5);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(mX + 29, posY + 17);
    ctx.lineTo(mX + mW, posY + 17);
    ctx.stroke();

    return posY + 23;
  };

  const fontSize = 10.8;
  const lineH = 16.5;

  y = drawContractRichParagraph(ctx, [
    { text: 'Conste por el presente documento privado el ', bold: false },
    { text: `${c.contractTitle || 'CONTRATO DE COMPRAVENTA Y PRESTACIÓN DE SERVICIOS'},`, bold: true },
    { text: ' que celebran de una parte ', bold: false },
    { text: `${c.companyName || 'LA EMPRESA'}`, bold: true },
    { text: ` con RUC N° ${c.companyRuc || '-'}, debidamente representada por `, bold: false },
    { text: `${c.repName || 'SU REPRESENTANTE LEGAL'}`, bold: true },
    { text: ` (DNI N° ${c.repDoc || '-'}), a quien en adelante se denominará `, bold: false },
    { text: 'EL PROVEEDOR;', bold: true },
    { text: ' y de la otra parte ', bold: false },
    { text: `${cName}`, bold: true },
    { text: `, identificado(a) con DNI/RUC N° ${cDoc}, a quien en adelante se denominará `, bold: false },
    { text: 'EL CLIENTE,', bold: true },
    { text: ' bajo los términos y condiciones siguientes:', bold: false }
  ], mX, y, mW, lineH, fontSize);

  y += 12;
  y = drawClauseHeader('01', 'PRIMERA: OBJETO DEL CONTRATO', y);
  y = drawContractRichParagraph(ctx, [
    { text: 'EL PROVEEDOR', bold: true },
    { text: ' se compromete a suministrar los bienes, equipos y/o ejecutar los servicios detallados estrictamente en la ', bold: false },
    { text: `Proforma N° ${prefix}${cleanRef}`, bold: true },
    { text: ` de fecha ${dateStr}, la cual ha sido debidamente revisada y aprobada por `, bold: false },
    { text: 'EL CLIENTE', bold: true },
    { text: ' y forma parte integrante e indivisible del presente contrato.', bold: false }
  ], mX, y, mW, lineH, fontSize);

  y += 12;
  y = drawClauseHeader('02', 'SEGUNDA: CONTRAPRESTACIÓN Y FORMA DE PAGO', y);
  y = drawContractRichParagraph(ctx, [
    { text: 'El monto total acordado asciende a la suma de ', bold: false },
    { text: `${sym} ${total.toFixed(2)} (${curName}),`, bold: true },
    { text: ' el cual EL CLIENTE se obliga a cancelar bajo la siguiente modalidad:', bold: false }
  ], mX, y, mW, lineH, fontSize);

  y += 5;
  y = drawContractRichParagraph(ctx, [
    { text: `• Pago de Adelanto (${advPct}%): `, bold: true },
    { text: 'A la suscripción del presente contrato, EL CLIENTE abona la suma exacta de ', bold: false },
    { text: `${sym} ${adelanto.toFixed(2)} (${curName}),`, bold: true },
    { text: ' en calidad de anticipo para la reserva, adquisición de suministros e inicio de trabajos.', bold: false }
  ], mX + 10, y, mW - 10, lineH, fontSize);

  y += 4;
  y = drawContractRichParagraph(ctx, [
    { text: `• Pago de Saldo Restante (${saldoPct}%): `, bold: true },
    { text: 'El saldo equivalente a ', bold: false },
    { text: `${sym} ${saldo.toFixed(2)} (${curName})`, bold: true },
    { text: ' será cancelado íntegramente contra la entrega y conformidad de los bienes y/o servicios pactados.', bold: false }
  ], mX + 10, y, mW - 10, lineH, fontSize);

  y += 12;
  y = drawClauseHeader('03', 'TERCERA: GARANTÍA, PLAZO DE ENTREGA Y CONFORMIDAD', y);
  const profGar = prof.obsGarantia || c.defaultGarantia || '12 MESES CONTRA DEFECTOS DE FÁBRICA';
  const profEnt = prof.obsEntrega || c.defaultEntrega || 'SEGÚN CRONOGRAMA ACORDADO';
  y = drawContractRichParagraph(ctx, [
    { text: 'Garantía comercial: ', bold: true },
    { text: `${profGar}. `, bold: false },
    { text: 'Plazo estimado de entrega: ', bold: true },
    { text: `${profEnt}. `, bold: false },
    { text: 'Las condiciones técnicas y validez se rigen por la proforma de referencia ', bold: false },
    { text: `${prefix}${cleanRef}.`, bold: true }
  ], mX, y, mW, lineH, fontSize);

  y += 12;
  y = drawClauseHeader('04', 'CUARTA: DISPOSICIONES COMPLEMENTARIAS Y CONFORMIDAD', y);
  const extraClauseText =
    (c.contractExtraClause || '').trim() ||
    'Toda modificación adicional solicitada por EL CLIENTE generará un reajuste proporcional en costos y plazos. En señal de conformidad con todas las cláusulas, ambas partes suscriben el presente documento en dos ejemplares del mismo tenor.';
  y = drawContractRichParagraph(ctx, [{ text: extraClauseText, bold: false }], mX, y, mW, lineH, fontSize);

  y += 12;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#334155';
  ctx.font = 'italic 700 10.5px "Exo 2", sans-serif';
  ctx.fillText(`${c.legalCity || 'Lima'}, ${longDateStr}.`, mX + mW, y);

  // 4. DOBLE FIRMA
  const sigY = Math.max(y + 105, 955);
  const colSigW = 265;
  const leftSigCenter = mX + colSigW / 2;
  const rightSigCenter = mX + mW - colSigW / 2;

  if (state.sigImgObj) {
    const sr = Math.min(168 / state.sigImgObj.width, 66 / state.sigImgObj.height);
    const sw = state.sigImgObj.width * sr;
    const sh = state.sigImgObj.height * sr;
    ctx.drawImage(state.sigImgObj, leftSigCenter - sw / 2, sigY - sh - 6, sw, sh);
  }

  ctx.strokeStyle = colDark;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(mX, sigY);
  ctx.lineTo(mX + colSigW, sigY);
  ctx.moveTo(mX + mW - colSigW, sigY);
  ctx.lineTo(mX + mW, sigY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = colDark;
  ctx.font = '800 10.5px "Exo 2", sans-serif';
  ctx.fillText((c.repName || c.companyName || 'REPRESENTANTE LEGAL').slice(0, 36), leftSigCenter, sigY + 8);
  ctx.fillStyle = '#334155';
  ctx.font = '600 9.8px "Exo 2", sans-serif';
  ctx.fillText(`DNI: ${c.repDoc || '-'}`, leftSigCenter, sigY + 23);
  ctx.fillStyle = colPrimary;
  ctx.font = '800 9.5px "Exo 2", sans-serif';
  ctx.fillText(`${c.repRole || 'Gerente General'} - ${(c.companyName || '').slice(0, 26)}`, leftSigCenter, sigY + 37);
  ctx.fillStyle = '#64748b';
  ctx.font = '800 8.5px "Orbitron", sans-serif';
  ctx.fillText('EL PROVEEDOR', leftSigCenter, sigY + 52);

  ctx.fillStyle = colDark;
  ctx.font = '800 10.5px "Exo 2", sans-serif';
  ctx.fillText(cName.slice(0, 36), rightSigCenter, sigY + 8);
  ctx.fillStyle = '#334155';
  ctx.font = '600 9.8px "Exo 2", sans-serif';
  ctx.fillText(`DNI / RUC: ${cDoc}`, rightSigCenter, sigY + 23);
  ctx.fillStyle = colAccent;
  ctx.font = '800 9.5px "Exo 2", sans-serif';
  ctx.fillText('CONFORMIDAD Y ACEPTACIÓN', rightSigCenter, sigY + 37);
  ctx.fillStyle = '#64748b';
  ctx.font = '800 8.5px "Orbitron", sans-serif';
  ctx.fillText('EL CLIENTE', rightSigCenter, sigY + 52);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '600 9px "Exo 2", sans-serif';
  ctx.fillText(
    `${c.companyName || c.appName}  •  RUC: ${c.companyRuc || '-'}  •  ${c.companyEmail || ''}`,
    PAGE_W / 2,
    PAGE_H - 28
  );

  ctx.fillStyle = topBarGrad;
  ctx.fillRect(0, PAGE_H - 7, PAGE_W, 7);

  ctx.restore();
  return { canvas, cleanRef };
};

export const previewContract = (id) => {
  state.lastPreviewedContractId = id;
  const box = document.getElementById('contractPreviewBox');
  const liveCanvas = document.getElementById('contractLiveCanvas');
  if (!box || !liveCanvas) return;
  box.classList.remove('hidden');
  buildContractCanvas(id, liveCanvas);
  box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

export const downloadContract = (id) => {
  const built = buildContractCanvas(id);
  if (!built) return;
  const c = state.companyConfig;
  const safeBrand = (c.appName || 'Contrato').replace(/[^a-zA-Z0-9]/g, '_');
  const prefix = c.profPrefix || 'PF-';
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  pdf.addImage(built.canvas.toDataURL('image/jpeg', 0.98), 'JPEG', 0, 0, 210, 297);
  pdf.save(`Contrato_${safeBrand}_${prefix}${built.cleanRef}.pdf`);
  callbacks.showToast(`Contrato ${prefix}${built.cleanRef} descargado en PDF.`);
};