import { setDoc } from 'firebase/firestore';
import { DEFAULT_COMPANY_CONFIG } from '../config/constants.js';
import { state, callbacks } from '../config/state.js';
import { getFirestorePathDoc, setCloudStatus } from './firebaseService.js';

export const backupDatabase = () => {
  const backupPayload = {
    timestamp: new Date().toISOString(),
    companyName: state.companyConfig.companyName,
    proformasCount: state.proformasList.length,
    catalogCount: state.productCatalog.length,
    companyConfig: state.companyConfig,
    proformas: state.proformasList,
    products: state.productCatalog
  };
  const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  const safeBrand = (state.companyConfig.appName || 'ProformaTech').replace(/[^a-zA-Z0-9]/g, '_');
  a.href = url;
  a.download = `Backup_${safeBrand}_${dateTag}.json`;
  a.click();
  URL.revokeObjectURL(url);
  callbacks.showToast('Copia de seguridad completa descargada.');
};

export const exportBackupAndRestoreUI = () => {
  const input = document.getElementById('importBackupInput');
  if (input) input.click();
};

export const handleImportBackupFile = (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (ev) => {
    try {
      const parsed = JSON.parse(ev.target.result);
      if (!state.fbUser || !state.fbDb) {
        callbacks.showToast('Debes estar conectado a Firebase para importar datos.');
        return;
      }
      setCloudStatus('syncing');
      let countP = 0;
      let countC = 0;

      if (parsed.companyConfig && typeof parsed.companyConfig === 'object') {
        await setDoc(getFirestorePathDoc('settings', 'company_config'), {
          ...DEFAULT_COMPANY_CONFIG,
          ...parsed.companyConfig,
          updatedAt: new Date().toISOString()
        });
      }
      if (Array.isArray(parsed.proformas)) {
        for (const pf of parsed.proformas) {
          const pfId = pf.id || 'PF_' + Date.now() + '_' + countP;
          await setDoc(getFirestorePathDoc('proformas', String(pfId)), {
            ...pf,
            id: String(pfId),
            items: Array.isArray(pf.items) ? pf.items : []
          });
          countP++;
        }
      }
      if (Array.isArray(parsed.products)) {
        for (const prod of parsed.products) {
          const prodId = prod.id || 'PROD_' + Date.now() + '_' + countC;
          await setDoc(getFirestorePathDoc('products', String(prodId)), {
            id: String(prodId),
            desc: (prod.desc || '').toUpperCase(),
            cost: parseFloat(prod.cost) || 0,
            price: parseFloat(prod.price) || 0
          });
          countC++;
        }
      }
      setCloudStatus('success');
      callbacks.showToast(`Backup restaurado en Firebase: ${countP} proformas y ${countC} productos.`);
    } catch (err) {
      console.error('Error importando backup:', err);
      setCloudStatus('error');
      callbacks.showToast('El archivo JSON no tiene un formato de respaldo válido.');
    }
  };
  reader.readAsText(file);
  event.target.value = '';
};