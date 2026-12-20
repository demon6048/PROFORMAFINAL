import { FIREBASE_CLIENTE, OPCIONES_CLIENTE } from '../cliente.config.js';

const env = import.meta.env || {};

const hasEnvFirebase = Boolean(
  env.VITE_FIREBASE_API_KEY &&
  env.VITE_FIREBASE_PROJECT_ID &&
  env.VITE_FIREBASE_APP_ID
);

// Modo híbrido: prioriza variables de Vercel si existen; si no, usa src/cliente.config.js
export const EMBEDDED_FIREBASE_CONFIG = hasEnvFirebase
  ? {
      apiKey: String(env.VITE_FIREBASE_API_KEY).trim(),
      authDomain: String(env.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
      projectId: String(env.VITE_FIREBASE_PROJECT_ID).trim(),
      storageBucket: String(env.VITE_FIREBASE_STORAGE_BUCKET || '').trim(),
      messagingSenderId: String(env.VITE_FIREBASE_MESSAGING_SENDER_ID || '').trim(),
      appId: String(env.VITE_FIREBASE_APP_ID).trim()
    }
  : {
      apiKey: String(FIREBASE_CLIENTE.apiKey || '').trim(),
      authDomain: String(FIREBASE_CLIENTE.authDomain || '').trim(),
      projectId: String(FIREBASE_CLIENTE.projectId || '').trim(),
      storageBucket: String(FIREBASE_CLIENTE.storageBucket || '').trim(),
      messagingSenderId: String(FIREBASE_CLIENTE.messagingSenderId || '').trim(),
      appId: String(FIREBASE_CLIENTE.appId || '').trim()
    };

export const IS_DEV_MODE =
  env.VITE_MODO_DESARROLLADOR !== undefined
    ? String(env.VITE_MODO_DESARROLLADOR).toLowerCase() === 'true'
    : Boolean(OPCIONES_CLIENTE?.modoDesarrollador);

export const INITIAL_CLIENT_PASSWORD =
  env.VITE_CLAVE_INICIAL || OPCIONES_CLIENTE?.claveInicial || 'admin123';