/**
 * Wählt, worüber die gemeinsame Welt läuft: eigener Cloudflare-Server (Standard) oder Firebase.
 * Ist der Cloudflare-Server nicht erreichbar (noch nicht eingerichtet oder Tageslimit im kostenlosen Tarif erreicht),
 * geht es automatisch über Firebase weiter, damit Gildehausen spielbar bleibt.
 */
import { CfNet } from './net-cf';
import { FireNet, type Net } from './net';
import { WELT_SERVER } from './welt-config';

export async function enterWorld(): Promise<Net> {
  if (!WELT_SERVER) return FireNet.enter();
  try {
    return await CfNet.enter(WELT_SERVER);
  } catch (e) {
    if (e instanceof Error && /voll/.test(e.message)) throw e;
    console.warn('Cloudflare-Welt nicht erreichbar, nutze Firebase', e);
    return FireNet.enter();
  }
}

export function watchWorldCount(cb: (n: number) => void): () => void {
  if (!WELT_SERVER) return FireNet.watchCount(cb);
  let off: (() => void) | null = null;
  let stopped = false;
  // Erst Cloudflare fragen; antwortet es nicht, zählt Firebase
  fetch(WELT_SERVER.replace(/\/$/, '') + '/welt/anzahl')
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      if (!stopped) off = CfNet.watchCount(WELT_SERVER, cb);
    })
    .catch(() => {
      if (!stopped) off = FireNet.watchCount(cb);
    });
  return () => {
    stopped = true;
    off?.();
  };
}
