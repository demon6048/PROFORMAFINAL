import securityOverlayHtml from './templates/securityOverlay.html?raw';
import headerHtml from './templates/header.html?raw';
import editorPanelHtml from './templates/editorPanel.html?raw';
import previewPanelHtml from './templates/previewPanel.html?raw';
import modalsHtml from './templates/modals.html?raw';
import dashboardModalHtml from './templates/dashboardModal.html?raw';

export const mountAppUI = () => {
  const appRoot = document.getElementById('app');
  if (!appRoot) return;

  appRoot.innerHTML = `
    ${securityOverlayHtml}
    ${headerHtml}
    <main class="flex-1 flex overflow-hidden relative bg-slate-50 flex-col lg:flex-row">
      ${editorPanelHtml}
      ${previewPanelHtml}
      ${modalsHtml}
    </main>
  `;

  // Sustituye el modal básico anterior por el Dashboard Tecnológico Multinivel
  const oldProfitModal = document.getElementById('profitModal');
  if (oldProfitModal) {
    oldProfitModal.outerHTML = dashboardModalHtml;
  } else {
    const mainEl = appRoot.querySelector('main');
    if (mainEl) mainEl.insertAdjacentHTML('beforeend', dashboardModalHtml);
  }
};