// Local persistence. The inspection document lives in localStorage (small,
// synchronous, survives reloads); photo blobs live in IndexedDB.

const DB_NAME = "property-turnover-checklist";
const DB_VERSION = 1;
const PHOTO_STORE = "photos";
export const DOC_KEY = "ptc:inspection:v1";

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PHOTO_STORE)) db.createObjectStore(PHOTO_STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return dbPromise;
}

function tx(mode, fn) {
  return openDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const transaction = db.transaction(PHOTO_STORE, mode);
        const store = transaction.objectStore(PHOTO_STORE);
        let result;
        try {
          result = fn(store);
        } catch (err) {
          reject(err);
          return;
        }
        transaction.oncomplete = () => resolve(result && "result" in result ? result.result : result);
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error);
      })
  );
}

export function saveDocument(doc) {
  try {
    localStorage.setItem(DOC_KEY, JSON.stringify(doc));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

export function loadDocument() {
  try {
    const raw = localStorage.getItem(DOC_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearDocument() {
  try {
    localStorage.removeItem(DOC_KEY);
  } catch {
    /* ignore */
  }
}

export function putPhoto(id, blob) {
  return tx("readwrite", (store) => store.put(blob, id));
}

export function getPhoto(id) {
  return tx("readonly", (store) => store.get(id));
}

export function deletePhoto(id) {
  return tx("readwrite", (store) => store.delete(id));
}

export function listPhotoIds() {
  return tx("readonly", (store) => store.getAllKeys());
}

export function clearPhotos() {
  return tx("readwrite", (store) => store.clear());
}

export async function deleteOrphanPhotos(keepIds) {
  const keep = new Set(keepIds);
  const ids = await listPhotoIds();
  const orphans = ids.filter((id) => !keep.has(id));
  for (const id of orphans) await deletePhoto(id);
  return orphans.length;
}

export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function dataUrlToBlob(dataUrl) {
  const response = await fetch(dataUrl);
  return response.blob();
}

export async function exportPhotoData(ids) {
  const out = {};
  for (const id of ids) {
    const blob = await getPhoto(id);
    if (blob) out[id] = await blobToDataUrl(blob);
  }
  return out;
}

export async function importPhotoData(photos) {
  for (const [id, dataUrl] of Object.entries(photos)) {
    await putPhoto(id, await dataUrlToBlob(dataUrl));
  }
}

function loadImage(file) {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => loadViaElement(file));
  }
  return loadViaElement(file);
}

function loadViaElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file could not be read as an image."));
    };
    img.src = url;
  });
}

// Downscale a photo on a canvas so local storage stays small and fast.
export async function downscaleImage(file, { maxEdge = 1280, quality = 0.72 } = {}) {
  if (!file || !/^image\//.test(file.type || "")) {
    throw new Error("Please choose an image file.");
  }
  const image = await loadImage(file);
  const srcW = image.width || image.naturalWidth;
  const srcH = image.height || image.naturalHeight;
  if (!srcW || !srcH) throw new Error("That image has no readable size.");
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  if (typeof image.close === "function") image.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("The photo could not be processed.");
  return { blob, width, height };
}

export async function estimateStorage() {
  if (navigator.storage && navigator.storage.estimate) {
    try {
      return await navigator.storage.estimate();
    } catch {
      return null;
    }
  }
  return null;
}
