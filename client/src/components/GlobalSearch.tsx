import { useEffect, useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { appPath, currentPath, navigate, useLocationKey } from '../utils/navigation';

/** Barre de recherche globale : présente dans l'en-tête de toutes les pages (écrans larges). */
export function GlobalSearch({ className = '' }: { className?: string }) {
  const locationKey = useLocationKey();
  const urlQuery = currentPath() === '/recherche' ? new URLSearchParams(window.location.search).get('q') || '' : '';
  const [value, setValue] = useState(urlQuery);
  useEffect(() => { setValue(urlQuery); }, [urlQuery, locationKey]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const q = value.trim();
    navigate(appPath(q ? `/recherche?q=${encodeURIComponent(q)}` : '/recherche'));
  };
  return (
    <form className={`global-search ${className}`.trim()} role="search" onSubmit={submit}>
      <Search size={17} aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => setValue(e.target.value)} placeholder="Rechercher une boutique, un plat, une annonce…" aria-label="Rechercher sur Loka" enterKeyHint="search" />
    </form>
  );
}
