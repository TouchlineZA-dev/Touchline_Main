/**
 * Local testing only: Fan Zone without signing in, as one of your local API's test fans.
 *
 * Loaded only by development builds (every import sits behind import.meta.env.DEV, so production builds leave this
 * file out; `npm run check:no-dev-fans` checks that). The fans come from VITE_SOCIAL_DEV_FANS in .env.local: a JSON list
 * of { "name": "...", "token": "..." }, with tokens from touchline-api's scripts/social/local-token.sh (signed by your
 * local API's secret, useless anywhere else). Never put a real token there.
 */

export interface DevFan {
    name: string;
    token: string;
}

const STORAGE_KEY = 'touchline.socialDevFan';

const parseFans = (): DevFan[] => {
    const raw = import.meta.env.VITE_SOCIAL_DEV_FANS as string | undefined;
    if (!raw) return [];
    try {
        const list: unknown = JSON.parse(raw);
        if (!Array.isArray(list)) return [];
        return list.filter(
            (f): f is DevFan => typeof f?.name === 'string' && typeof f?.token === 'string' && f.token.trim().length > 0
        );
    } catch {
        console.warn('VITE_SOCIAL_DEV_FANS is not valid JSON: expected [{"name":"...","token":"..."}]');
        return [];
    }
};

export const devFans: DevFan[] = parseFans();

let selectedInMemory: string | null = null;

const readSelected = (): string | null => {
    try {
        return window.localStorage.getItem(STORAGE_KEY) ?? selectedInMemory;
    } catch {
        return selectedInMemory;
    }
};

/** The selected test fan (the first one until you pick another). */
export const currentDevFan = (): DevFan | null => {
    if (devFans.length === 0) return null;
    const name = readSelected();
    return devFans.find((f) => f.name === name) ?? devFans[0];
};

export const devFanToken = (): string | null => currentDevFan()?.token.trim() ?? null;

/** Switch fan: remembered across reloads; the caller re-installs the token provider so Fan Zone reloads. */
export const selectDevFan = (name: string) => {
    selectedInMemory = name;
    try {
        window.localStorage.setItem(STORAGE_KEY, name);
    } catch {
        // private mode: the choice lasts until reload
    }
};
