import securityOverlayHtml from './templates/securityOverlay.html?raw';
import headerHtml from './templates/header.html?raw';
import editorPanelHtml from './templates/editorPanel.html?raw';
import previewPanelHtml from './templates/previewPanel.html?raw';
import modalsHtml from './templates/modals.html?raw';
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

  // Limpia cualquier #historyModal antiguo que haya quedado dentro de modals.html
  appRoot.querySelectorAll('#historyModal').forEach((el) => el.remove());

  // Monta BD Proformas en su propio host de nivel superior (inmune a modales rotos)
  let historyHost = document.getElementById('historyModalHost');
  if (!historyHost) {
    historyHost = document.createElement('div');
    historyHost.id = 'historyModalHost';
    document.body.appendChild(historyHost);
  }
  historyHost.innerHTML = historyModalHtml;

  // Monta el Dashboard en su propio contenedor independiente fuera de modals.html
  let dashHost = document.getElementById('dashboardModalHost');
  if (!dashHost) {
    dashHost = document.createElement('div');
    dashHost.id = 'dashboardModalHost';
    document.body.appendChild(dashHost);
  }
  const staleDash = appRoot.querySelector('#profitModal');
  if (staleDash) staleDash.remove();
  dashHost.innerHTML = dashboardModalHtml;
};
