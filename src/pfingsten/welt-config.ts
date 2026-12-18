/**
 * Echtzeit-Server der gemeinsamen Welt (Cloudflare Worker aus worker/welt).
 * Leer = Gildehausen nutzt wie früher Firebase.
 * Die Adresse zeigt Cloudflare nach dem ersten Deployment an, z. B. 'https://gildehausen-welt.dein-name.workers.dev'.
 */
const WELT_URL = 'https://gildehausen-welt.lukiz215.workers.dev';

export const WELT_SERVER: string = (import.meta.env.VITE_WELT_URL as string | undefined) || WELT_URL;
