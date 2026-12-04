/**
 * Local testing only: Fan Zone without signing in, as one of your local API's test fans.
 *
 * Development builds only: it's required only inside `if (__DEV__)` blocks, which Metro removes from release bundles,
 * so release builds leave this file out. The fans come from EXPO_PUBLIC_SOCIAL_DEV_FANS in .env.local: a JSON list of
 * { "name": "...", "token": "..." }, with tokens from touchline-api's scripts/social/local-token.sh (signed by your
 * local API's secret, useless anywhere else). Never put a real token there.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export interface DevFan {
  name: string;
  token: string;
}

const STORAGE_KEY = 'touchline.socialDevFan';

function parseFans(): DevFan[] {
  // Dot notation: Expo only inlines EXPO_PUBLIC_ variables read as process.env.EXPO_PUBLIC_X.
  const raw = process.env.EXPO_PUBLIC_SOCIAL_DEV_FANS;
  if (!raw) return [];
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((f): f is DevFan => typeof f?.name === 'string' && typeof f?.token === 'string' && f.token.trim().length > 0);
  } catch {
    console.warn('EXPO_PUBLIC_SOCIAL_DEV_FANS is not valid JSON: expected [{"name":"...","token":"..."}]');
    return [];
  }
}

export const devFans: DevFan[] = parseFans();

let selected: string | null = null;
const listeners = new Set<() => void>();

// The last choice survives app reloads.
AsyncStorage.getItem(STORAGE_KEY)
  .then((name) => {
    if (name && name !== selected && devFans.some((f) => f.name === name)) {
      selected = name;
      listeners.forEach((l) => l());
    }
  })
  .catch(() => undefined);

/** The selected test fan (the first one until you pick another). */
export function currentDevFan(): DevFan | null {
  if (devFans.length === 0) return null;
  return devFans.find((f) => f.name === selected) ?? devFans[0];
}

export function devFanToken(): string | null {
  return currentDevFan()?.token.trim() ?? null;
}

export function selectDevFan(name: string) {
  if (name === currentDevFan()?.name) return;
  selected = name;
  AsyncStorage.setItem(STORAGE_KEY, name).catch(() => undefined);
  listeners.forEach((l) => l());
}

/** Called when the test fan changes (picked here, or restored from storage at startup). */
export function onDevFanChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
