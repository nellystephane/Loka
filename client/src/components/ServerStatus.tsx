import { useEffect, useState } from 'react';
import { API_BASE } from '../services/apiConfig';

/** Bandeau discret affiché quand le serveur Loka ne répond pas (démarrage à froid, coupure réseau…). Se retire seul dès qu'il répond. */
export function ServerStatus() {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const ping = async () => {
      const controller = new AbortController();
      const abort = window.setTimeout(() => controller.abort(), 8000);
      try {
        const response = await fetch(`${API_BASE}/api/health`, { signal: controller.signal, cache: 'no-store' });
        if (!response.ok) throw new Error(String(response.status));
        if (!cancelled) setDown(false);
      } catch {
        if (cancelled) return;
        setDown(true);
        attempts += 1;
        if (attempts < 12) timer = window.setTimeout(ping, 5000);
      } finally { window.clearTimeout(abort); }
    };
    void ping();
    return () => { cancelled = true; if (timer) window.clearTimeout(timer); };
  }, []);
  if (!down) return null;
  return <div className="loka-server-status" role="status">Le serveur Loka démarre ou est injoignable. Vos données s’afficheront dès qu’il répond…</div>;
}
