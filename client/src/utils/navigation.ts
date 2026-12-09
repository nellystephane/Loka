import { useEffect, useState } from 'react';

const NAVIGATE_EVENT = 'loka:navigate';

export function appPath(path: string) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = window.location.pathname === '/Loka' || window.location.pathname.startsWith('/Loka/') ? '/Loka' : '';
  return `${base}${normalized}` || '/';
}

/** Chemin applicatif courant, sans le préfixe /Loka de GitHub Pages. */
export function currentPath() {
  return window.location.pathname.replace(/^\/Loka(?=\/|$)/, '') || '/';
}

/**
 * Navigation interne sans rechargement de la page.
 * `to` est une URL déjà préfixée (résultat de appPath) ou un chemin absolu.
 */
export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(to) || to.startsWith('//')) {
    window.location.assign(to);
    return;
  }
  const target = to.startsWith('/Loka/') || to === '/Loka' ? to : appPath(to);
  if (options.replace) window.history.replaceState(null, '', target);
  else window.history.pushState(null, '', target);
  window.dispatchEvent(new Event(NAVIGATE_EVENT));
  window.scrollTo(0, 0);
}

/** Retourne une clé qui change à chaque navigation (chemin + paramètres). */
export function useLocationKey() {
  const read = () => window.location.pathname + window.location.search;
  const [key, setKey] = useState(read);
  useEffect(() => {
    const update = () => setKey(read());
    window.addEventListener('popstate', update);
    window.addEventListener(NAVIGATE_EVENT, update);
    return () => {
      window.removeEventListener('popstate', update);
      window.removeEventListener(NAVIGATE_EVENT, update);
    };
  }, []);
  return key;
}
