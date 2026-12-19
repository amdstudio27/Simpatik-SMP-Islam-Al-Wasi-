export type IlsOfflineMedia = {
  key: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  size: number;
  savedAt: number;
};

const DB_NAME = 'simpatik-ils-offline';
const STORE_NAME = 'media';
const DB_VERSION = 1;

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('Penyimpanan offline tidak didukung pada browser ini.'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Penyimpanan offline gagal dibuka.'));
  });
}

export async function getOfflineMedia(key: string): Promise<IlsOfflineMedia | null> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).get(key);
    request.onsuccess = () => { db.close(); resolve((request.result as IlsOfflineMedia | undefined) || null); };
    request.onerror = () => { db.close(); reject(request.error || new Error('Materi offline gagal dibaca.')); };
  });
}

export async function listOfflineMedia(): Promise<IlsOfflineMedia[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readonly').objectStore(STORE_NAME).getAll();
    request.onsuccess = () => { db.close(); resolve((request.result as IlsOfflineMedia[]) || []); };
    request.onerror = () => { db.close(); reject(request.error || new Error('Daftar unduhan gagal dibaca.')); };
  });
}

export async function saveOfflineMedia(key: string, blob: Blob, fileName: string): Promise<void> {
  if ('storage' in navigator && navigator.storage.estimate) {
    const estimate = await navigator.storage.estimate();
    if (typeof estimate.quota === 'number' && typeof estimate.usage === 'number' &&
        estimate.quota - estimate.usage < blob.size) {
      throw new Error('Ruang penyimpanan perangkat tidak mencukupi untuk file ini.');
    }
    if (navigator.storage.persist) {
      await navigator.storage.persist().catch(() => false);
    }
  }
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const record: IlsOfflineMedia = {
      key,
      blob,
      fileName,
      mimeType: blob.type || 'application/octet-stream',
      size: blob.size,
      savedAt: Date.now(),
    };
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).put(record);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error || new Error('File gagal disimpan offline.')); };
  });
}

export async function deleteOfflineMedia(key: string): Promise<void> {
  const db = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = db.transaction(STORE_NAME, 'readwrite').objectStore(STORE_NAME).delete(key);
    request.onsuccess = () => { db.close(); resolve(); };
    request.onerror = () => { db.close(); reject(request.error || new Error('File offline gagal dihapus.')); };
  });
}
