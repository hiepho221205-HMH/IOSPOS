import * as SecureStore from 'expo-secure-store';
import type { AppRole, StaffProfile } from '@/types/pos';

const PERSISTENT_AUTH_KEY = 'goc_pos_persistent_auth_v1';
export const DEFAULT_GRACE_PERIOD_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface PersistentAuthSnapshot {
  userId: string;
  email: string;
  role: AppRole;
  profile: StaffProfile | null;
  lastVerifiedAt: number;
}

export async function savePersistentSession(
  snapshot: Omit<PersistentAuthSnapshot, 'lastVerifiedAt'>
): Promise<void> {
  const payload: PersistentAuthSnapshot = {
    ...snapshot,
    lastVerifiedAt: Date.now(),
  };
  await SecureStore.setItemAsync(PERSISTENT_AUTH_KEY, JSON.stringify(payload));
}

export async function loadPersistentSession(): Promise<PersistentAuthSnapshot | null> {
  try {
    const raw = await SecureStore.getItemAsync(PERSISTENT_AUTH_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistentAuthSnapshot;
  } catch {
    return null;
  }
}

export function isSessionGracePeriodValid(
  snapshot: PersistentAuthSnapshot | null,
  gracePeriodMs: number = DEFAULT_GRACE_PERIOD_MS
): boolean {
  if (!snapshot || !snapshot.lastVerifiedAt) return false;
  return Date.now() - snapshot.lastVerifiedAt <= gracePeriodMs;
}

export async function clearPersistentSession(): Promise<void> {
  await SecureStore.deleteItemAsync(PERSISTENT_AUTH_KEY).catch(() => {});
}
