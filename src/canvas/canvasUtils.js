import { PAGE_W, PAGE_H, MM_TO_PX, RENDER_SCALE } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';

export const resetLayoutDefaults = () => {
  document.getElementById('cfg_mTop').value = 14;
  document.getElementById('cfg_mBottom').value = 16;
  document.getElementById('cfg_mLeft').value = 14;
  document.getElementById('cfg_mRight').value = 14;
  document.getElementById('cfg_bgOpacity').value = 100;
  document.getElementById('cfg_glassOpacity').value = 72;
  callbacks.updatePreview();
};

export const getLayoutConfig = () => {
  const mTopMm = parseFloat(document.getElementById('cfg_mTop')?.value) || 14;
  const mBottomMm = parseFloat(document.getElementById('cfg_mBottom')?.value) || 16;
  const mLeftMm = parseFloat(document.getElementById('cfg_mLeft')?.value) || 14;
  const mRightMm = parseFloat(document.getElementById('cfg_mRight')?.value) || 14;
  const showGuides = !!document.getElementById('cfg_showGuides')?.checked;
  const bgOpacity = Math.min(100, Math.max(5, parseFloat(document.getElementById('cfg_bgOpacity')?.value) || 100)) / 100;
  const glassOpacity = Math.min(98, Math.max(20, parseFloat(document.getElementById('cfg_glassOpacity')?.value) || 72)) / 100;

  return {
    topPx: Math.round(mTopMm * MM_TO_PX),
    bottomPx: Math.round(mBottomMm * MM_TO_PX),
    leftPx: Math.round(mLeftMm * MM_TO_PX),
    rightPx: Math.round(mRightMm * MM_TO_PX),
    showGuides,
    bgOpacity,
    glassOpacity
  };
};

export function drawRoundedRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export function wrapCanvasText(ctx, text, maxWidth) {
  const rawLines = String(text || '-').split('\n');
  const lines = [];
  rawLines.forEach((raw) => {
    const words = raw.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      return;
    }
    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const testLine = currentLine + ' ' + words[i];
      if (ctx.measureText(testLine).width <= maxWidth) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  });
  return lines.length > 0 ? lines : ['-'];
}

export function drawProceduralTechBackground(ctx, cfg) {
  const c = state.companyConfig;
  ctx.save();
  ctx.globalAlpha = cfg.bgOpacity;

  const bgGrad = ctx.createLinearGradient(0, 0, PAGE_W, PAGE_H);
  bgGrad.addColorStop(0, '#f8fafc');
  bgGrad.addColorStop(0.5, '#ffffff');
  bgGrad.addColorStop(1, '#f1f5f9');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  ctx.globalAlpha = 0.09 * cfg.bgOpacity;
  ctx.fillStyle = c.accentColor || '#0284c7';
  ctx.beginPath();
  ctx.moveTo(PAGE_W - 260, 0);
  ctx.lineTo(PAGE_W, 0);
  ctx.lineTo(PAGE_W, 190);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = c.primaryColor || '#1e3a8a';
  ctx.beginPath();
  ctx.moveTo(0, PAGE_H - 180);
  ctx.lineTo(240, PAGE_H);
  ctx.lineTo(0, PAGE_H);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.85 * cfg.bgOpacity;
  const barGrad = ctx.createLinearGradient(0, PAGE_H - 8, PAGE_W, PAGE_H - 8);
  barGrad.addColorStop(0, c.darkColor || '#090d16');
  barGrad.addColorStop(0.5, c.primaryColor || '#1e3a8a');
  barGrad.addColorStop(1, c.accentColor || '#0284c7');
  ctx.fillStyle = barGrad;
  ctx.fillRect(0, PAGE_H - 7, PAGE_W, 7);

  ctx.globalAlpha = 0.06 * cfg.bgOpacity;
  ctx.fillStyle = c.primaryColor || '#1e3a8a';
  for (let gx = 28; gx < PAGE_W; gx += 34) {
    for (let gy = 28; gy < PAGE_H; gy += 34) {
      ctx.fillRect(gx, gy, 1.5, 1.5);
    }
  }
  ctx.restore();
}

export function createHiDPICanvasPage(cfg) {
  const card = document.createElement('div');
  card.className = 'a4-canvas-card';
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W * RENDER_SCALE;
  canvas.height = PAGE_H * RENDER_SCALE;
  card.appendChild(canvas);

  const ctx = canvas.getContext('2d');
  ctx.scale(RENDER_SCALE, RENDER_SCALE);

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);

  if (state.bgImgObj) {
    ctx.save();
    ctx.globalAlpha = cfg.bgOpacity;
    ctx.drawImage(state.bgImgObj, 0, 0, PAGE_W, PAGE_H);
    ctx.restore();
  } else {
    drawProceduralTechBackground(ctx, cfg);
  }

  if (cfg.showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(
      cfg.leftPx,
      cfg.topPx,
      PAGE_W - cfg.leftPx - cfg.rightPx,
      PAGE_H - cfg.topPx - cfg.bottomPx
    );
    ctx.restore();
  }

  return { card, canvas, ctx };
}