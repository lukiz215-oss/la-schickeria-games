/**
 * Film im Lili-Kino. Erlaubt sind:
 *  - ein YouTube-Link (https://www.youtube.com/watch?v=… oder https://youtu.be/…)
 *  - eine eigene Videodatei in public/kino/ (z. B. 'kino/film.mp4')
 * Leer = Leinwand zeigt „Film folgt“.
 */
export const KINO_FILM = 'https://youtu.be/FJdbzIfYW1o';

export type FilmSource = { kind: 'youtube'; src: string } | { kind: 'file'; src: string } | null;

export function filmSource(url = KINO_FILM): FilmSource {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/);
  if (yt) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&playsinline=1` };
  if (/\.(mp4|webm|m4v)(\?|$)/i.test(url)) return { kind: 'file', src: /^https?:/.test(url) ? url : `${import.meta.env.BASE_URL}${url}` };
  return null;
}
