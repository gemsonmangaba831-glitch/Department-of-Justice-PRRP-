import type { CaseStage, SecurityIncidentCategory, UserRole } from '../types.ts';
import {
  getDeviceIdentity,
  setCachedDeviceBanReceipt,
} from './deviceSecurity.ts';

export async function apiFetch<T>(
  url: string,
  options: {
    method?: string;
    token?: string | null;
    body?: unknown;
  } = {}
): Promise<T> {
  const device = await getDeviceIdentity();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-PRRP-Device-Id': device.deviceId,
    'X-PRRP-Device-FP': device.deviceFingerprint,
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    banned?: boolean;
    banRecord?: {
      id?: string;
      category?: SecurityIncidentCategory;
      reason?: string;
      bannedAt?: string;
      ownerEmail?: string;
    };
  };
  if (!res.ok) {
    if (res.status === 403 && data.banned && data.banRecord) {
      setCachedDeviceBanReceipt({
        id: data.banRecord.id || 'ban-active',
        category: data.banRecord.category || 'HACK_ATTEMPT',
        reason: data.banRecord.reason || data.error || 'Device banned for security violation.',
        bannedAt: data.banRecord.bannedAt || new Date().toISOString(),
        ownerEmail: data.banRecord.ownerEmail || 'gemsonmangaba831@gmail.com',
      });
    }
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'System Administrator';
    case 'CIDG':
      return 'CIDG Personnel';
    case 'RTC':
      return 'Regional Trial Court';
    case 'SUPREME_COURT':
      return 'Supreme Court';
    case 'DOJ':
      return 'DOJ Prosecutor';
    case 'CITIZEN':
      return 'Citizen / Visitor';
  }
}

export function formatCaseStage(stage: CaseStage): string {
  switch (stage) {
    case 'SUBMITTED_TO_DOJ':
      return 'Pending DOJ Endorsement';
    case 'FILED_AT_RTC':
      return 'Active at Regional Trial Court';
    case 'RTC_REMANDED_TO_CIDG':
      return 'Remanded to CIDG';
    case 'ELEVATED_TO_SUPREME_COURT':
      return 'Elevated to Supreme Court';
    case 'SC_FINAL_RULING':
      return 'Supreme Court Final Ruling';
    case 'RTC_CLOSED':
      return 'Resolved at Regional Trial Court';
  }
}

export function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-PH', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
