/**
 * Offline scan storage using localStorage as a fallback
 * when the backend canister is unavailable.
 */

const OFFLINE_KEY = "cotton_offline_scans";

export interface OfflineScan {
  id: string; // stringified bigint
  timestamp: string; // stringified bigint
  rdValue: number;
  plusBValue: number;
  grade: string;
  note: string;
  companyName: string;
  lotNo: string;
  prNo: string;
}

export function getOfflineScans(): OfflineScan[] {
  try {
    const raw = localStorage.getItem(OFFLINE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as OfflineScan[];
  } catch {
    return [];
  }
}

export function saveOfflineScan(scan: OfflineScan): void {
  try {
    const existing = getOfflineScans();
    existing.push(scan);
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(existing));
  } catch {
    // localStorage may be unavailable (private mode, storage full)
  }
}

export function removeOfflineScan(id: string): void {
  try {
    const existing = getOfflineScans();
    const filtered = existing.filter((s) => s.id !== id);
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(filtered));
  } catch {
    // ignore
  }
}

export function clearOfflineScans(): void {
  try {
    localStorage.removeItem(OFFLINE_KEY);
  } catch {
    // ignore
  }
}
