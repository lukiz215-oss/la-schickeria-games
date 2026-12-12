/**
 * Video-Chat (LiveKit). Leer = Video-Chat ist ausgeblendet.
 * Hier die Adresse des Cloudflare Workers eintragen (siehe worker/livekit-token.js und README),
 * z. B. 'https://gildehausen-token.dein-name.workers.dev'.
 */
const TOKEN_URL = 'https://gildehausen-token.lukiz215.workers.dev';

export const LIVEKIT_TOKEN_URL: string = TOKEN_URL || ((import.meta.env.VITE_LIVEKIT_TOKEN_URL as string | undefined) ?? '');
