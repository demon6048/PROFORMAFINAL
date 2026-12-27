import { DEFAULT_COMPANY_CONFIG } from './constants.js';
import { EMBEDDED_FIREBASE_CONFIG } from './firebaseConfig.js';

// Estado global centralizado compartido entre todos los módulos
export const state = {
  companyConfig: structuredClone(DEFAULT_COMPANY_CONFIG),
  draftCompanyAssets: { logoData: '', bgData: '', sigData: '', faviconData: '' },
  items: [{ id: 1, qty: 1, desc: '', cost: 0, price: 0 }],
  viewMode: 'detalle',
  currentEditId: null,
  proformasList: [],
  rawProductsDocs: [],
  productCatalog: [],
  localClientsDB: [],
  proformaImages: [],
  proformaImageObjects: [],
  renderedCanvases: [],
  bgImgObj: null,
  logoImgObj: null,
  sigImgObj: null,
  lastPreviewedContractId: null,

  // Control de arranque y autoguardado real (cada 7s a BD Proformas)
  appDataInitialized: false,
  lastDraftHash: '',
  lastSavedProformaHash: '',
  lastSavedImagesHash: '',
  isSavingProforma: false,
  draftRestored: false,
  autoSaveIntervalId: null,

  // Estado Firebase
  fbApp: null,
  fbAuth: null,
  fbDb: null,
  fbUser: null,
  fbProjectId: EMBEDDED_FIREBASE_CONFIG.projectId,
  fbAppId: EMBEDDED_FIREBASE_CONFIG.projectId || 'proformatech-enterprise',
  fbLastError: '',
  fbLegacySourceType: '',
  fbLegacySourceLabel: '',
  fbLegacyCount: 0,
  fbLegacyProductsSourceType: '',
  fbLegacyProductsSourceLabel: '',
  fbLegacyProductsCount: 0,
  fbUnsubscribers: []
};

// Registro de callbacks para evitar dependencias circulares entre servicios y UI
export const callbacks = {
  refreshIcons: () => {},
  showToast: () => {},
  applyCompanyConfigToUI: () => {},
  updatePreview: () => {},
  renderItems: () => {},
  setMode: () => {},
  renderHistoryTable: () => {},
  updateClientDatalists: () => {},
  renderContractTable: () => {},
  renderCatalogTable: () => {},
  updateDatalist: () => {},
  renderDashboard: () => {},
  triggerAutoSaveProforma: null
};
