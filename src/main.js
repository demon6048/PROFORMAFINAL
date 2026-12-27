import './styles/main.css';

import { callbacks } from './config/state.js';
import { mountAppUI } from './ui/mountUI.js';
import { refreshIcons } from './ui/icons.js';
import {
  showToast,
  closeConfirmModal,
  openWipModal,
  closeWipModal,
  toggleMenu,
  initGlobalMenuListener
} from './ui/notifications.js';

import { retryFirebaseConnection, copyRecommendedRules } from './services/firebaseService.js';
import {
  backupDatabase,
  exportBackupAndRestoreUI,
  handleImportBackupFile
} from './services/backupService.js';
import {
  updateClientDatalists,
  handleClientAutoFill,
  searchDocument
} from './services/documentApi.js';

import { resetLayoutDefaults } from './canvas/canvasUtils.js';
import {
  updatePreview,
  adjustPreviewScale,
  generatePDF
} from './canvas/proformaEngine.js';
import { previewContract, downloadContract } from './canvas/contractEngine.js';

import {
  applyCompanyConfigToUI,
  handleConfigAssetUpload,
  handleConfigAssetUrl,
  clearConfigAsset,
  useLogoAsFavicon
} from './modules/assetsManager.js';
import {
  togglePasswordVisibility,
  verifyAppPassword,
  lockAppSession,
  initSecurityGate
} from './modules/securityGate.js';
import {
  initFormListeners,
  setMode,
  moveItemUp,
  moveItemDown,
  renderItems,
  updateItem,
  addItemRow,
  removeItem,
  removeImage,
  saveProforma,
  clearForm
} from './modules/proformaForm.js';
import {
  openProductAutocomplete,
  handleProductAutocompleteKey,
  initProductAutocomplete
} from './modules/productAutocomplete.js';
import {
  switchSettingsTab,
  openSettingsModal,
  closeSettingsModal,
  saveCompanySettings,
  resetCompanyConfigDefaults,
  connectCustomFirebase,
  copyEmbeddedFirebaseSnippet
} from './modules/settingsModal.js';
import {
  openHistory,
  closeHistory,
  renderHistoryTable,
  loadProforma,
  deleteProformaRecord,
  changeProformaStatus
} from './modules/historyModal.js';
import {
  openCatalogModal,
  closeCatalogModal,
  renderCatalogTable,
  updateDatalist,
  addCatalogItem,
  deleteCatalogItem,
  syncCatalogFromProformas
} from './modules/catalogModal.js';
import {
  openContractModal,
  closeContractModal,
  renderContractTable
} from './modules/contractModal.js';
import {
  openProfitModal,
  closeProfitModal,
  renderDashboard,
  setDashPreset,
  applyDashCustomFilters,
  setDashLevelTab,
  exportDashCSV,
  openProformaFromDash
} from './modules/profitModal.js';
import { sendWhatsApp, sendContractWhatsApp } from './modules/whatsappService.js';

// 1. Montar toda la interfaz modular en #app
mountAppUI();

// 2. Conectar callbacks internos entre servicios y módulos
Object.assign(callbacks, {
  refreshIcons,
  showToast,
  applyCompanyConfigToUI,
  updatePreview,
  renderItems,
  setMode,
  renderHistoryTable,
  updateClientDatalists,
  renderContractTable,
  renderCatalogTable,
  updateDatalist,
  renderDashboard
});

// 3. Exponer manejadores globales para los eventos de las plantillas HTML
Object.assign(window, {
  // Seguridad y precarga
  verifyAppPassword,
  togglePasswordVisibility,
  lockAppSession,

  // Notificaciones y menú
  showToast,
  closeConfirmModal,
  openWipModal,
  closeWipModal,
  toggleMenu,

  // Motor gráfico y PDF
  updatePreview,
  resetLayoutDefaults,
  generatePDF,
  previewContract,
  downloadContract,

  // Formulario principal
  setMode,
  moveItemUp,
  moveItemDown,
  updateItem,
  addItemRow,
  removeItem,
  removeImage,
  saveProforma,
  clearForm,

  // Autocompletado de productos
  openProductAutocomplete,
  handleProductAutocompleteKey,

  // Clientes y API DNI/RUC
  handleClientAutoFill,
  searchDocument,

  // WhatsApp
  sendWhatsApp,
  sendContractWhatsApp,

  // Historial BD Proformas
  openHistory,
  closeHistory,
  renderHistoryTable,
  loadProforma,
  deleteProformaRecord,
  changeProformaStatus,

  // Contratos
  openContractModal,
  closeContractModal,

  // Catálogo
  openCatalogModal,
  closeCatalogModal,
  addCatalogItem,
  deleteCatalogItem,
  syncCatalogFromProformas,

  // Dashboard Financiero Multinivel
  openProfitModal,
  closeProfitModal,
  setDashPreset,
  applyDashCustomFilters,
  setDashLevelTab,
  exportDashCSV,
  openProformaFromDash,

  // Configuración Empresarial, Favicon y Firebase
  openSettingsModal,
  closeSettingsModal,
  switchSettingsTab,
  saveCompanySettings,
  resetCompanyConfigDefaults,
  connectCustomFirebase,
  copyEmbeddedFirebaseSnippet,
  handleConfigAssetUpload,
  handleConfigAssetUrl,
  clearConfigAsset,
  useLogoAsFavicon,
  retryFirebaseConnection,
  copyRecommendedRules,

  // Backups
  backupDatabase,
  exportBackupAndRestoreUI,
  handleImportBackupFile
});

// 4. Registrar listeners globales y arrancar el sistema
initGlobalMenuListener();
initFormListeners();
initProductAutocomplete();
window.addEventListener('resize', adjustPreviewScale);

initSecurityGate();
