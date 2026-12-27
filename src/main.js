import {
  openClientAutocomplete,
  handleClientAutocompleteKey,
  initClientAutocomplete
} from './modules/clientAutocomplete.js';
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

import {
  retryFirebaseConnection,
  copyRecommendedRules
} from './services/firebaseService.js';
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
  changeProformaStatus,
  forceReloadProformas,
  testFirebaseWriteRead,
  migrateLegacyProformas
} from './modules/historyModal.js';
import {
  openCatalogModal,
  closeCatalogModal,
  renderCatalogTable,
  updateDatalist,
  addCatalogItem,
  deleteCatalogItem,
  syncCatalogFromProformas,
  editCatalogItem,
  cancelCatalogEdit,
  forceReloadCatalog,
  handleCatalogFormKey,
  migrateLegacyProducts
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

mountAppUI();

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

Object.assign(window, {
  verifyAppPassword,
  togglePasswordVisibility,
  lockAppSession,

  showToast,
  closeConfirmModal,
  openWipModal,
  closeWipModal,
  toggleMenu,

  updatePreview,
  resetLayoutDefaults,
  generatePDF,
  previewContract,
  downloadContract,

  setMode,
  moveItemUp,
  moveItemDown,
  updateItem,
  addItemRow,
  removeItem,
  removeImage,
  saveProforma,
  clearForm,

  openProductAutocomplete,
  handleProductAutocompleteKey,

  handleClientAutoFill,
  searchDocument,

  sendWhatsApp,
  sendContractWhatsApp,

  openHistory,
  closeHistory,
  renderHistoryTable,
  loadProforma,
  deleteProformaRecord,
  changeProformaStatus,
  forceReloadProformas,
  testFirebaseWriteRead,
  migrateLegacyProformas,

  openContractModal,
  closeContractModal,

  openCatalogModal,
  closeCatalogModal,
  addCatalogItem,
  deleteCatalogItem,
  syncCatalogFromProformas,

  openProfitModal,
  closeProfitModal,
  setDashPreset,
  applyDashCustomFilters,
  setDashLevelTab,
  exportDashCSV,
  openProformaFromDash,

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

  backupDatabase,
  exportBackupAndRestoreUI,
  handleImportBackupFile
});

initGlobalMenuListener();
initFormListeners();
initProductAutocomplete();
window.addEventListener('resize', adjustPreviewScale);

initSecurityGate();

/* PASO1_HISTORY_WINDOW_BIND */
Object.assign(window, {
  openHistory,
  closeHistory,
  renderHistoryTable,
  loadProforma,
  deleteProformaRecord,
  changeProformaStatus,
  forceReloadProformas,
  testFirebaseWriteRead,
  migrateLegacyProformas
});

/* PASO2_CATALOG_AND_DASH_BIND */
Object.assign(callbacks, {
  renderCatalogTable,
  renderDashboard
});

Object.assign(window, {
  openCatalogModal,
  closeCatalogModal,
  renderCatalogTable,
  addCatalogItem,
  editCatalogItem,
  cancelCatalogEdit,
  deleteCatalogItem,
  syncCatalogFromProformas,
  forceReloadCatalog,
  handleCatalogFormKey,
  migrateLegacyProducts,
  openProfitModal,
  closeProfitModal,
  setDashPreset,
  applyDashCustomFilters,
  setDashLevelTab,
  exportDashCSV,
  openProformaFromDash
});

/* PASO3_CATALOG_CLIENT_AC_AUTOSAVE */
Object.assign(window, {
  openClientAutocomplete,
  handleClientAutocompleteKey,
  openCatalogModal,
  closeCatalogModal,
  renderCatalogTable,
  addCatalogItem,
  editCatalogItem,
  cancelCatalogEdit,
  deleteCatalogItem,
  syncCatalogFromProformas,
  forceReloadCatalog,
  handleCatalogFormKey,
  migrateLegacyProducts
});
initClientAutocomplete();
