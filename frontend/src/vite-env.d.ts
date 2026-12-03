/// <reference types="vite/client" />

interface ImportMetaEnv {
    readonly VITE_API_BASE_URL?: string;
    /** "true" shows Fan Zone (touchline-api's social module). Default off. */
    readonly VITE_SOCIAL_ENABLED?: string;
    /** touchline-api's /api/v1 for Fan Zone; falls back to VITE_API_BASE_URL. */
    readonly VITE_SOCIAL_API_BASE_URL?: string;
    /** Local testing only: a token from your local API. Ignored in production builds. */
    readonly VITE_SOCIAL_DEV_TOKEN?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
