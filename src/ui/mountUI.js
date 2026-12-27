import securityOverlayHtml from './templates/securityOverlay.html?raw';
import headerHtml from './templates/header.html?raw';
import editorPanelHtml from './templates/editorPanel.html?raw';
import previewPanelHtml from './templates/previewPanel.html?raw';
import modalsHtml from './templates/modals.html?raw';
import catalogModalHtml from './templates/catalogModal.html?raw';
import historyModalHtml from './templates/historyModal.html?raw';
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

  // BD Proformas en contenedor independiente
  appRoot.querySelectorAll('#historyModal').forEach((el) => el.remove());
  let historyHost = document.getElementById('historyModalHost');
  if (!historyHost) {
    historyHost = document.createElement('div');
    historyHost.id = 'historyModalHost';
    document.body.appendChild(historyHost);
  }
  historyHost.innerHTML = historyModalHtml;

  // Catálogo en contenedor independiente fuera de modals.html
  appRoot.querySelectorAll('#catalogModal').forEach((el) => el.remove());
  let catalogHost = document.getElementById('catalogModalHost');
  if (!catalogHost) {
    catalogHost = document.createElement('div');
    catalogHost.id = 'catalogModalHost';
    document.body.appendChild(catalogHost);
  }
  catalogHost.innerHTML = catalogModalHtml;

  // Dashboard en contenedor independiente
  appRoot.querySelectorAll('#profitModal').forEach((el) => el.remove());
  let dashHost = document.getElementById('dashboardModalHost');
  if (!dashHost) {
    dashHost = document.createElement('div');
    dashHost.id = 'dashboardModalHost';
    document.body.appendChild(dashHost);
  }
  dashHost.innerHTML = dashboardModalHtml;
};
