import { EMBEDDED_FIREBASE_CONFIG, INITIAL_CLIENT_PASSWORD } from './firebaseConfig.js';

const safeProjectKey = String(EMBEDDED_FIREBASE_CONFIG.projectId || 'default')
  .toLowerCase()
  .replace(/[^a-z0-9_-]/g, '_');

export const PAGE_W = 794;
export const PAGE_H = 1123;
export const MM_TO_PX = PAGE_W / 210;
export const RENDER_SCALE = 2.5;

// Sesión y cookie aisladas por cada base de datos Firebase
export const AUTH_COOKIE_NAME = `pf_auth_${safeProjectKey}`;
export const AUTH_SESSION_KEY = `pf_session_${safeProjectKey}`;
export const DEFAULT_PASS_B64 = btoa(INITIAL_CLIENT_PASSWORD || 'admin123');

// Configuración base marca blanca
export const DEFAULT_COMPANY_CONFIG = {
  appName: 'PROFORMATECH',
  appSubtitle: 'PLATAFORMA EMPRESARIAL CLOUD',
  companyName: 'TU EMPRESA S.A.C.',
  companyRuc: '20000000001',
  companyAddress: 'AV. PRINCIPAL 123 - OFICINA 201',
  companyPhone: '999 000 000',
  companyEmail: 'ventas@tuempresa.com',
  footerThankYou: '¡Gracias por su preferencia y confianza comercial!',
  profPrefix: 'PF-',
  currencySymbol: 'S/',
  currencyName: 'Soles',
  waCountryCode: '51',
  primaryColor: '#1e3a8a',
  accentColor: '#0284c7',
  darkColor: '#090d16',
  logoData: '',
  bgData: '',
  sigData: '',
  faviconData: '',
  bankHolder: 'TU EMPRESA S.A.C.',
  bankLine1: 'BCP SOLES: 000-00000000-0-00   |   CCI: 00200000000000000000',
  bankLine2: '',
  walletLabel: 'YAPE',
  walletDefaultNumber: '999 000 000',
  taxName: 'I.G.V.',
  taxRate: 18,
  taxExemptLabel: 'EXONERADO (0%)',
  defaultGarantia: '12 MESES CONTRA DEFECTOS DE FÁBRICA',
  defaultEntrega: '24 A 48 HORAS TRAS CONFIRMACIÓN',
  defaultValidez: '3 DÍAS ÚTILES',
  repName: 'NOMBRE DEL REPRESENTANTE LEGAL',
  repDoc: '00000000',
  repRole: 'Gerente General',
  legalCity: 'Lima',
  contractTitle: 'CONTRATO DE COMPRAVENTA Y PRESTACIÓN DE SERVICIOS',
  defaultAdvancePct: 50,
  contractExtraClause:
    'Toda modificación adicional solicitada por EL CLIENTE fuera del alcance especificado en la proforma generará un reajuste proporcional en los costos y plazos de entrega. Para cualquier controversia, ambas partes se someten a la jurisdicción de los jueces y tribunales correspondientes.',
  accessPasswordB64: DEFAULT_PASS_B64,
  requirePassword: true,
  customFirebase: {
    apiKey: EMBEDDED_FIREBASE_CONFIG.apiKey,
    authDomain: EMBEDDED_FIREBASE_CONFIG.authDomain,
    projectId: EMBEDDED_FIREBASE_CONFIG.projectId,
    storageBucket: EMBEDDED_FIREBASE_CONFIG.storageBucket,
    messagingSenderId: EMBEDDED_FIREBASE_CONFIG.messagingSenderId,
    appId: EMBEDDED_FIREBASE_CONFIG.appId
  }
};

// Evita bloqueos indefinidos en operaciones de red/Firebase
export const withTimeout = (promise, ms, label = 'Tiempo de espera agotado') => {
  let timerId;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(label)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timerId));
};

// Convierte enlaces cortos de Imgur (imgur.com/ID) a enlace directo (i.imgur.com/ID.png)
export const normalizeImgurUrl = (rawUrl) => {
  const url = String(rawUrl || '').trim();
  if (!url || url.startsWith('data:')) return url;
  const shortMatch = url.match(/^https?:\/\/(?:www\.)?imgur\.com\/([a-zA-Z0-9]+)(?:\.[a-zA-Z0-9]+)?\/?$/i);
  if (shortMatch && shortMatch[1] && !['a', 'gallery', 't', 'r'].includes(shortMatch[1].toLowerCase())) {
    return `https://i.imgur.com/${shortMatch[1]}.png`;
  }
  return url;
};

// Elimina prefijos duplicados del número de proforma
export const cleanProformaCode = (raw, profPrefix = 'PF-') => {
  const escaped = (profPrefix || 'PF-').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return String(raw || '0000')
    .replace(new RegExp(`^${escaped}`, 'i'), '')
    .replace(/^PF-/i, '')
    .trim();
};