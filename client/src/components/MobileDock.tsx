import type { ComponentType } from 'react';
import { Search } from 'lucide-react';
import { appPath, navigate } from '../utils/navigation';

export type DockItem = { key: string; label: string; icon: ComponentType<{ size?: number }>; href?: string; active: boolean; onClick?: () => void };

/** Navigation mobile : pilule flottante (l'élément actif affiche son libellé) + bouton rond de recherche. */
export function MobileDock({ items, showSearch = true }: { items: DockItem[]; showSearch?: boolean }) {
  return (
    <div className="loka-dock" role="presentation">
      <nav className="loka-dock-pill" aria-label="Navigation mobile">
        {items.map(({ key, label, icon: Icon, href, active, onClick }) => {
          const content = <><Icon size={20} />{active && <span>{label}</span>}</>;
          return href
            ? <a key={key} className={`loka-dock-item ${active ? 'active' : ''}`} href={href} aria-current={active ? 'page' : undefined} aria-label={label}>{content}</a>
            : <button key={key} type="button" className={`loka-dock-item ${active ? 'active' : ''}`} onClick={onClick} aria-label={label} aria-expanded={active}>{content}</button>;
        })}
      </nav>
      {showSearch && <button type="button" className="loka-dock-search" onClick={() => navigate(appPath('/recherche'))} aria-label="Rechercher"><Search size={22} /></button>}
    </div>
  );
}
