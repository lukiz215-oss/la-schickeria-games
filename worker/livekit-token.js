/**
 * Cloudflare Worker für den Video-Chat in Gildehausen.
 * Gibt jedem Spieler einen LiveKit-Zugangsschlüssel für den Raum seiner Welt (höchstens 5 Personen).
 *
 * Einstellungen (im Cloudflare-Dashboard unter Settings > Variables and Secrets):
 *   LIVEKIT_URL         z. B. wss://gildehausen-abc123.livekit.cloud
 *   LIVEKIT_API_KEY     aus LiveKit Cloud > Settings > API Keys
 *   LIVEKIT_API_SECRET  ebenda (als „Secret“ anlegen)
 *   ALLOWED_ORIGINS     optional, Standard: https://lukiz215-oss.github.io
 *
 * Ohne Build-Schritt: Der Inhalt dieser Datei kann direkt in den Worker-Editor kopiert werden.
 */

const MAX_PARTICIPANTS = 5;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || 'https://lukiz215-oss.github.io').split(',').map((s) => s.trim());
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0],
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'POST') return json({ error: 'Nur POST' }, 405, cors);
    if (!allowed.includes(origin)) return json({ error: 'Herkunft nicht erlaubt' }, 403, cors);
    if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) return json({ error: 'LiveKit ist im Worker nicht eingerichtet' }, 500, cors);

    const body = await request.json().catch(() => ({}));
    const room = String(body.room || '');
    const identity = String(body.identity || '');
    const name = String(body.name || '').slice(0, 20);
    if (!/^gildehausen-(\d{4}|welt)$/.test(room) || !/^[A-Za-z0-9_-]{1,128}$/.test(identity)) return json({ error: 'Ungültige Anfrage' }, 400, cors);

    const now = Math.floor(Date.now() / 1000);
    const key = env.LIVEKIT_API_KEY;
    const secret = env.LIVEKIT_API_SECRET;

    // Raum mit Platz für höchstens 5 Leute anlegen (gibt es ihn schon, bleibt er wie er ist)
    try {
      const admin = await sign({ iss: key, nbf: now - 10, exp: now + 60, video: { roomCreate: true } }, secret);
      await fetch(env.LIVEKIT_URL.replace(/^ws/, 'http') + '/twirp/livekit.RoomService/CreateRoom', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + admin, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: room, max_participants: MAX_PARTICIPANTS, empty_timeout: 300 }),
      });
    } catch {
      /* Raum wird sonst beim Beitritt automatisch angelegt */
    }

    const token = await sign(
      { iss: key, sub: identity, name, nbf: now - 10, exp: now + 6 * 3600, video: { room, roomJoin: true, canPublish: true, canSubscribe: true } },
      secret,
    );
    return json({ token, url: env.LIVEKIT_URL }, 200, cors);
  },
};

function json(data, status, headers) {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');
const enc = new TextEncoder();

/** JWT mit HS256, so wie LiveKit es erwartet. */
async function sign(payload, secret) {
  const head = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, enc.encode(head + '.' + body));
  return head + '.' + body + '.' + b64url(sig);
}
