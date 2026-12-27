import { DEFAULT_COMPANY_CONFIG } from './constants.js';
import { EMBEDDED_FIREBASE_CONFIG } from './firebaseConfig.js';

export const state = {
  companyConfig: structuredClone(DEFAULT_COMPANY_CONFIG),
  draftCompanyAssets: { logoData: '', bgData: '', sigData: '', faviconData: '' },
  items: [{ id: 1, qty: 1, desc: '', cost: 0, price: 0 }],
  viewMode: 'detalle',
  currentEditId: null,
  proformasList: [],
  productCatalog: [],
  localClientsDB: [],
  proformaImages: [],
  proformaImageObjects: [],
  renderedCanvases: [],
  bgImgObj: null,
  logoImgObj: null,
  sigImgObj: null,
  lastPreviewedContractId: null,

  appDataInitialized: false,
  lastDraftHash: '',
  draftRestored: false,
  autoSaveIntervalId: null,

  fbApp: null,
  fbAuth: null,
  fbDb: null,
  fbUser: null,
  fbProjectId: EMBEDDED_FIREBASE_CONFIG.projectId,
  fbAppId: EMBEDDED_FIREBASE_CONFIG.projectId || 'proformatech-enterprise',
  fbLastError: '',
  fbLegacyAppIdDetected: '',
  fbLegacyCount: 0,
  fbUnsubscribers: []
};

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
  renderDashboard: () => {}
};
