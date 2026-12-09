import { useEffect, useState } from 'react';
import { StorefrontRenderer, type StorefrontType } from '../../components/storefront/StorefrontRenderer';
import { getPublicStorefront, getPublicStorefrontBySpace } from '../../services/storefrontPublic';
import { appPath, navigate } from '../../utils/navigation';

export function PublicStorefront({ type, slug, spaceId }: { type?: StorefrontType; slug?: string; spaceId?: string }) {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(Boolean(slug || spaceId));

  useEffect(() => {
    if (!slug && !spaceId) { setLoading(false); return; }
    let alive = true;
    setLoading(true); setError(''); setData(null);
    const task = slug ? getPublicStorefront(slug) : getPublicStorefrontBySpace(type || 'boutique', spaceId!);
    task
      .then((value) => { if (alive) setData(value); })
      .catch((e) => { if (alive) setError(e instanceof Error ? e.message : 'Vitrine introuvable.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [slug, spaceId, type]);

  if (loading) return <div className="commerce-empty"><span className="section-eyebrow">Vitrine</span><h3>Chargement…</h3></div>;
  if (error || !data) {
    return <div className="commerce-empty"><span className="section-eyebrow">Vitrine</span><h3>{error || 'Vitrine introuvable.'}</h3><button type="button" className="button button-secondary" onClick={() => navigate(appPath('/recherche'))}>Explorer Loka</button></div>;
  }

  const raw = data?.config?.espaceType || type || 'vente';
  const resolved: StorefrontType = raw === 'restauration' || raw === 'restaurant' ? 'restaurant' : raw === 'hotel' ? 'hotel' : 'boutique';
  const space = data?.espace || {};
  const custom = data?.config && !data.config.parDefaut;
  return (
    <div className="public-storefront">
      <StorefrontRenderer
        type={resolved}
        templateId={data?.config?.template || undefined}
        data={data}
        accent={data?.config?.accent || space?.couleurPrincipale || '#007AFF'}
        secondary={custom ? data.config.couleurSecondaire : undefined}
        background={custom ? data.config.couleurFond : undefined}
      />
    </div>
  );
}
