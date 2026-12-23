import { Track } from '../types';

const DB_NAME = 'globalbeat-offline-vault';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';

export interface OfflineTrackRecord {
  id: string;
  track: Track;
  audioBlob: Blob;
  coverBlob?: Blob;
  sizeBytes: number;
  downloadedAt: number;
}

export interface OfflineTrackMeta {
  id: string;
  track: Track;
  sizeBytes: number;
  downloadedAt: number;
  localCoverUrl?: string;
}

export interface OfflineStorageSummary {
  trackBytes: number;
  usedBytes: number;
  quotaBytes: number | null;
  count: number;
}

const activeAudioUrls = new Map<string, string>();
const activeCoverUrls = new Map<string, string>();

function openVaultDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open offline storage'));
  });
}

export async function saveOfflineTrack(
  track: Track,
  audioBlob: Blob,
  coverBlob?: Blob
): Promise<OfflineTrackMeta> {
  const db = await openVaultDB();
  const sizeBytes = audioBlob.size + (coverBlob?.size || 0);
  const record: OfflineTrackRecord = {
    id: track.id,
    track: { ...track },
    audioBlob,
    coverBlob,
    sizeBytes,
    downloadedAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save offline track'));
  });
  db.close();

  // Refresh cached blob URLs cleanly
  const oldAudio = activeAudioUrls.get(track.id);
  if (oldAudio) URL.revokeObjectURL(oldAudio);
  activeAudioUrls.set(track.id, URL.createObjectURL(audioBlob));

  let localCoverUrl: string | undefined;
  if (coverBlob && coverBlob.size > 0) {
    const oldCover = activeCoverUrls.get(track.id);
    if (oldCover) URL.revokeObjectURL(oldCover);
    localCoverUrl = URL.createObjectURL(coverBlob);
    activeCoverUrls.set(track.id, localCoverUrl);
  }

  return {
    id: record.id,
    track: record.track,
    sizeBytes: record.sizeBytes,
    downloadedAt: record.downloadedAt,
    localCoverUrl,
  };
}

export async function getAllOfflineMeta(): Promise<OfflineTrackMeta[]> {
  try {
    const db = await openVaultDB();
    const records = await new Promise<OfflineTrackRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => reject(req.error);
    });
    db.close();

    return records
      .sort((a, b) => b.downloadedAt - a.downloadedAt)
      .map((rec) => {
        let localCoverUrl = activeCoverUrls.get(rec.id);
        if (!localCoverUrl && rec.coverBlob && rec.coverBlob.size > 0) {
          localCoverUrl = URL.createObjectURL(rec.coverBlob);
          activeCoverUrls.set(rec.id, localCoverUrl);
        }
        return {
          id: rec.id,
          track: localCoverUrl ? { ...rec.track, coverUrl: localCoverUrl } : rec.track,
          sizeBytes: rec.sizeBytes,
          downloadedAt: rec.downloadedAt,
          localCoverUrl,
        };
      });
  } catch {
    return [];
  }
}

export async function getOfflineTrackAudioUrl(trackId: string): Promise<string | null> {
  const cached = activeAudioUrls.get(trackId);
  if (cached) return cached;

  try {
    const db = await openVaultDB();
    const rec = await new Promise<OfflineTrackRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(trackId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();

    if (!rec?.audioBlob) return null;
    const blobUrl = URL.createObjectURL(rec.audioBlob);
    activeAudioUrls.set(trackId, blobUrl);
    return blobUrl;
  } catch {
    return null;
  }
}

export async function deleteOfflineTrack(trackId: string): Promise<void> {
  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(trackId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();

  const audioUrl = activeAudioUrls.get(trackId);
  if (audioUrl) {
    URL.revokeObjectURL(audioUrl);
    activeAudioUrls.delete(trackId);
  }
  const coverUrl = activeCoverUrls.get(trackId);
  if (coverUrl) {
    URL.revokeObjectURL(coverUrl);
    activeCoverUrls.delete(trackId);
  }
}

export async function clearAllOfflineTracks(): Promise<void> {
  const db = await openVaultDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();

  activeAudioUrls.forEach((url) => URL.revokeObjectURL(url));
  activeAudioUrls.clear();
  activeCoverUrls.forEach((url) => URL.revokeObjectURL(url));
  activeCoverUrls.clear();
}

export async function getOfflineStorageSummary(
  records?: OfflineTrackMeta[]
): Promise<OfflineStorageSummary> {
  const list = records ?? (await getAllOfflineMeta());
  const trackBytes = list.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);

  let usedBytes = trackBytes;
  let quotaBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number') usedBytes = Math.max(trackBytes, est.usage);
      if (typeof est.quota === 'number' && est.quota > 0) quotaBytes = est.quota;
    } catch {
      // keep fallback numbers
    }
  }

  return {
    trackBytes,
    usedBytes,
    quotaBytes,
    count: list.length,
  };
}
