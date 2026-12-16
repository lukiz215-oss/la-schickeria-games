import { useEffect, useState } from 'preact/hooks';

export type Route =
  | { view: 'home' }
  | { view: 'host' }
  | { view: 'demo' }
  | { view: 'saufomat' }
  | { view: 'pfingsten' }
  | { view: 'kalender' }
  | { view: 'datenschutz' }
  | { view: 'play'; code?: string }
  | { view: 'screen'; code?: string };

/** Hash-Routen, weil GitHub Pages keine SPA-Umleitungen kennt: #/host, #/play, #/join/4827, #/screen/4827 */
export function parse(hash: string): Route {
  const [, view, code] = hash.replace(/^#/, '').split('/');
  if (view === 'host') return { view: 'host' };
  if (view === 'demo') return { view: 'demo' };
  if (view === 'saufomat') return { view: 'saufomat' };
  if (view === 'kalender') return { view: 'kalender' };
  if (view === 'datenschutz') return { view: 'datenschutz' };
  if (view === 'pfingsten' || view === 'gildehausen') return { view: 'pfingsten' };
  if (view === 'play' || view === 'join') return { view: 'play', code };
  if (view === 'screen') return { view: 'screen', code };
  return { view: 'home' };
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parse(location.hash));
    addEventListener('hashchange', onChange);
    return () => removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
