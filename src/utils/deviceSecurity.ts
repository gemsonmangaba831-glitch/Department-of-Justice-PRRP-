import type { SecurityIncidentCategory } from '../types.ts';

const DEVICE_ID_STORAGE_KEY = 'prrp_device_guard_id';
const DEVICE_BAN_STORAGE_KEY = 'prrp_device_ban_receipt';
const IDB_NAME = 'prrp_security_guard_db';
const IDB_STORE = 'device_guard';

export interface DeviceIdentity {
  deviceId: string;
  deviceFingerprint: string;
}

export interface DeviceBanNotice {
  id: string;
  category: SecurityIncidentCategory;
  reason: string;
  bannedAt: string;
  ownerEmail: string;
}

let cachedIdentity: DeviceIdentity | null = null;
let identityPromise: Promise<DeviceIdentity> | null = null;

function readIdbDeviceId(): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readonly');
          const store = tx.objectStore(IDB_STORE);
          const getReq = store.get(DEVICE_ID_STORAGE_KEY);
          getReq.onsuccess = () => {
            resolve(typeof getReq.result === 'string' ? getReq.result : null);
          };
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function writeIdbDeviceId(id: string): void {
  try {
    if (typeof indexedDB === 'undefined') return;
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(id, DEVICE_ID_STORAGE_KEY);
      } catch {
        // ignore storage restrictions
      }
    };
  } catch {
    // ignore
  }
}

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (!ctx) return 'no-canvas';
    ctx.textBaseline = 'top';
    ctx.font = '14px Georgia';
    ctx.fillStyle = '#132B5B';
    ctx.fillRect(4, 4, 80, 20);
    ctx.fillStyle = '#D97706';
    ctx.fillText('PRRP-DOJ-SEC-2026', 8, 12);
    return canvas.toDataURL().slice(-64);
  } catch {
    return 'canvas-blocked';
  }
}

async function computeHardwareFingerprint(): Promise<string> {
  const nav = typeof navigator !== 'undefined' ? navigator : ({} as Navigator);
  const scr = typeof screen !== 'undefined' ? screen : ({} as Screen);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const mem = (nav as Navigator & { deviceMemory?: number }).deviceMemory ?? 'na';
  const rawSignals = [
    nav.userAgent || '',
    nav.platform || '',
    nav.language || '',
    Array.isArray(nav.languages) ? nav.languages.join(',') : '',
    String(nav.hardwareConcurrency ?? 'na'),
    String(mem),
    String(nav.maxTouchPoints ?? 0),
    `${scr.width || 0}x${scr.height || 0}x${scr.colorDepth || 0}`,
    tz,
    getCanvasSignature(),
  ].join('|');

  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const bytes = new TextEncoder().encode(rawSignals);
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 48);
    }
  } catch {
    // fallback below
  }

  let hash = 2166136261;
  for (let i = 0; i < rawSignals.length; i++) {
    hash ^= rawSignals.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `fp${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export async function getDeviceIdentity(): Promise<DeviceIdentity> {
  if (cachedIdentity) return cachedIdentity;
  if (identityPromise) return identityPromise;

  identityPromise = (async () => {
    let storedId: string | null = null;
    try {
      storedId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    } catch {
      storedId = null;
    }

    if (!storedId) {
      storedId = await readIdbDeviceId();
    }

    const fingerprint = await computeHardwareFingerprint();
    if (!storedId) {
      const rand =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
          : Math.random().toString(36).slice(2, 12);
      storedId = `dev-${fingerprint.slice(0, 12)}-${rand}`;
    }

    try {
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, storedId);
    } catch {
      // ignore
    }
    writeIdbDeviceId(storedId);

    cachedIdentity = {
      deviceId: storedId,
      deviceFingerprint: fingerprint,
    };
    return cachedIdentity;
  })();

  return identityPromise;
}

export function setCachedDeviceBanReceipt(ban: DeviceBanNotice): void {
  try {
    localStorage.setItem(DEVICE_BAN_STORAGE_KEY, JSON.stringify(ban));
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<DeviceBanNotice>('prrp-device-banned', { detail: ban }));
  }
}

export function getCachedDeviceBanReceipt(): DeviceBanNotice | null {
  try {
    const raw = localStorage.getItem(DEVICE_BAN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DeviceBanNotice>;
    if (!parsed || !parsed.reason) return null;
    return {
      id: parsed.id || 'ban-local',
      category: parsed.category || 'HACK_ATTEMPT',
      reason: parsed.reason,
      bannedAt: parsed.bannedAt || new Date().toISOString(),
      ownerEmail: parsed.ownerEmail || 'gemsonmangaba831@gmail.com',
    };
  } catch {
    return null;
  }
}

export function clearCachedDeviceBanReceipt(): void {
  try {
    localStorage.removeItem(DEVICE_BAN_STORAGE_KEY);
  } catch {
    // ignore
  }
}
