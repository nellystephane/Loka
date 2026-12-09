import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { appPath, navigate } from '../../utils/navigation';

/** Retour à la page précédente de l'application, ou à l'accueil si on arrive directement sur le lien. */
export function goBackOrHome(fallback = '/') {
  if (window.history.length > 1 && document.referrer.startsWith(window.location.origin)) window.history.back();
  else navigate(appPath(fallback));
}

/**
 * Grand modal pour les flux de création (annonce, produit, plat, chambre…).
 * S'affiche par-dessus la page, défile à l'intérieur, se ferme avec Échap, la croix ou un clic à l'extérieur.
 */
export function LargeModal({ title, children, onClose, fallback = '/' }: { title: string; children: ReactNode; onClose?: () => void; fallback?: string }) {
  const close = onClose ?? (() => goBackOrHome(fallback));
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <div className="lm-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section className="lm" role="dialog" aria-modal="true" aria-label={title}>
        <header className="lm-head">
          <h2>{title}</h2>
          <button type="button" className="loka-icon-btn" onClick={close} aria-label="Fermer"><X size={18} /></button>
        </header>
        <div className="lm-body">{children}</div>
      </section>
    </div>
  );
}
