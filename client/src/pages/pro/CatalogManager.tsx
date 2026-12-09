import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '../../components/primitives';
import { BoutiqueCatalogManager } from './BoutiqueCatalogManager';
import { deleteCatalogItem, listMyCatalog, updateCatalogItem, type CatalogItem, type CatalogKind } from '../../services/catalogue';
import { getSpaces } from '../../services/professional';

type Space = { type: string; id: string; name: string };

const KIND_BY_SPACE: Record<string, CatalogKind> = { vente: 'produit', restauration: 'plat', hotel: 'chambre' };
const TEXT: Record<CatalogKind, { title: string; add: string; empty: string; singular: string }> = {
  produit: { title: 'Mes produits', add: 'Ajouter un produit', empty: 'Aucun produit pour le moment. Ajoutez le premier : il apparaîtra dans votre vitrine.', singular: 'produit' },
  plat: { title: 'Ma carte', add: 'Ajouter un plat', empty: 'Votre carte est vide. Ajoutez un premier plat pour alimenter votre vitrine.', singular: 'plat' },
  chambre: { title: 'Mes chambres', add: 'Ajouter une chambre', empty: 'Aucune chambre enregistrée. Ajoutez un premier type de chambre.', singular: 'chambre' }
};
const SPACE_LABEL: Record<string, string> = { vente: 'Boutique', restauration: 'Restaurant', hotel: 'Hôtel', livraison: 'Livreur', agence_livraison: 'Agence' };
const money = (value: unknown) => `${Number(value || 0).toLocaleString('fr-FR')} FCFA`;

/** Élément visible du public ? (produit : statut, plat/chambre : disponible) */
function isOnline(kind: CatalogKind, item: CatalogItem) {
  return kind === 'produit' ? item.statut === 'disponible' : item.disponible !== false;
}

export function CatalogManager() {
  const token = window.localStorage.getItem('token') || '';
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceId, setSpaceId] = useState('');
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<{ open: boolean; editing: CatalogItem | null }>({ open: false, editing: null });
  const [confirmId, setConfirmId] = useState('');
  const [busyId, setBusyId] = useState('');

  const catalogSpaces = useMemo(() => spaces.filter((space) => KIND_BY_SPACE[space.type]), [spaces]);
  const active = catalogSpaces.find((space) => space.id === spaceId) || catalogSpaces[0];
  const kind = active ? KIND_BY_SPACE[active.type] : undefined;

  useEffect(() => {
    if (!token) return;
    getSpaces(token)
      .then((list: Space[]) => {
        setSpaces(list);
        const wanted = new URLSearchParams(window.location.search).get('espaceId');
        const first = list.find((space) => space.id === wanted && KIND_BY_SPACE[space.type]) || list.find((space) => KIND_BY_SPACE[space.type]);
        if (first) setSpaceId(first.id); else setLoading(false);
      })
      .catch(() => { setError('Impossible de charger vos espaces.'); setLoading(false); });
  }, [token]);

  const load = useCallback(async () => {
    if (!kind) return;
    setLoading(true); setError('');
    try { setItems(await listMyCatalog(kind, token)); } catch (e) { setError(e instanceof Error ? e.message : 'Chargement impossible.'); } finally { setLoading(false); }
  }, [kind, token]);
  useEffect(() => { void load(); }, [load]);

  async function toggle(item: CatalogItem) {
    if (!kind) return;
    setBusyId(item._id); setError('');
    const online = isOnline(kind, item);
    const payload = kind === 'produit' ? { statut: online ? 'archive' : 'disponible' } : { disponible: !online };
    try { await updateCatalogItem(kind, item._id, payload, token); setNotice(online ? 'Masqué de votre vitrine.' : 'Visible dans votre vitrine.'); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Action impossible.'); } finally { setBusyId(''); }
  }
  async function remove(item: CatalogItem) {
    if (!kind) return;
    setBusyId(item._id); setError('');
    try { await deleteCatalogItem(kind, item._id, token); setConfirmId(''); setNotice('Élément supprimé.'); await load(); } catch (e) { setError(e instanceof Error ? e.message : 'Suppression impossible.'); } finally { setBusyId(''); }
  }

  if (!token) return <main className="professional-page"><h2>Connectez-vous pour gérer votre catalogue</h2><a className="button button-primary" href="/connexion">Se connecter</a></main>;
  if (!loading && spaces.length > 0 && catalogSpaces.length === 0) {
    return <main className="professional-page"><header className="professional-page-head"><div><span className="section-eyebrow">Catalogue</span><h2>Pas de catalogue pour cet espace</h2><p>Les produits, plats et chambres concernent les boutiques, restaurants et hôtels. Vos missions se trouvent dans « Mes livraisons ».</p></div></header><a className="button button-primary" href="/pro/livraisons">Ouvrir mes livraisons</a></main>;
  }
  if (!loading && spaces.length === 0 && !error) {
    return <main className="professional-page"><header className="professional-page-head"><div><span className="section-eyebrow">Catalogue</span><h2>Aucun espace professionnel</h2><p>Créez d’abord une boutique, un restaurant ou un hébergement.</p></div></header><a className="button button-primary" href="/mon-espace">Créer un espace</a></main>;
  }

  const text = kind ? TEXT[kind] : TEXT.produit;
  return (
    <main className="professional-page catalog-list-page">
      <header className="professional-page-head">
        <div><span className="section-eyebrow">Catalogue{active ? ` · ${SPACE_LABEL[active.type]}` : ''}</span><h2>{text.title}</h2><p>{active?.name}. Modifiez, masquez ou supprimez vos éléments ; les changements apparaissent aussitôt dans votre vitrine.</p></div>
        <div className="catalog-list-actions">
          <a className="button button-secondary" href="/pro/vitrine">Voir ma vitrine</a>
          <Button onClick={() => setForm({ open: true, editing: null })}><Plus size={16} /> {text.add}</Button>
        </div>
      </header>

      {catalogSpaces.length > 1 && <label className="catalog-space-select">Espace<select value={active?.id || ''} onChange={(e) => { setSpaceId(e.target.value); setItems([]); }}>{catalogSpaces.map((space) => <option key={space.id} value={space.id}>{space.name} · {SPACE_LABEL[space.type]}</option>)}</select></label>}
      {notice && <div className="commerce-inline-state" role="status">{notice}</div>}
      {error && <div className="commerce-inline-state error" role="alert">{error} <button type="button" className="catalog-link-btn" onClick={() => void load()}>Réessayer</button></div>}

      {loading ? <div className="catalog-skeleton" aria-busy="true"><span /><span /><span /></div> : items.length === 0 && !error ? (
        <section className="catalog-empty"><p>{text.empty}</p><Button onClick={() => setForm({ open: true, editing: null })}><Plus size={16} /> {text.add}</Button></section>
      ) : (
        <ul className="catalog-rows">
          {items.map((item) => {
            const online = kind ? isOnline(kind, item) : true;
            const price = item.prixParNuit ?? item.prix;
            const label = item.categorie || item.type || '';
            return (
              <li key={item._id} className={`catalog-row${online ? '' : ' is-off'}`}>
                <div className="catalog-row-media">{item.photos?.[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <span>{item.nom.slice(0, 1).toUpperCase()}</span>}</div>
                <div className="catalog-row-main">
                  <strong>{item.nom}</strong>
                  <span>{[label, kind === 'chambre' ? `${money(price)} / nuit` : money(price), kind === 'produit' ? `Stock : ${item.quantiteDisponible ?? 0}` : ''].filter(Boolean).join(' · ')}</span>
                  <em className={online ? 'tag-on' : 'tag-off'}>{online ? 'En ligne' : kind === 'produit' && item.statut === 'rupture' ? 'En rupture' : 'Masqué'}</em>
                </div>
                {confirmId === item._id ? (
                  <div className="catalog-row-actions confirm"><span>Supprimer définitivement ?</span><button type="button" className="danger" disabled={busyId === item._id} onClick={() => void remove(item)}>Oui, supprimer</button><button type="button" onClick={() => setConfirmId('')}>Annuler</button></div>
                ) : (
                  <div className="catalog-row-actions">
                    <button type="button" onClick={() => setForm({ open: true, editing: item })} aria-label={`Modifier ${item.nom}`}><Pencil size={15} /> <span>Modifier</span></button>
                    <button type="button" disabled={busyId === item._id} onClick={() => void toggle(item)} aria-label={online ? 'Masquer' : 'Afficher'}>{online ? <EyeOff size={15} /> : <Eye size={15} />} <span>{online ? 'Masquer' : 'Afficher'}</span></button>
                    <button type="button" className="danger" onClick={() => setConfirmId(item._id)} aria-label={`Supprimer ${item.nom}`}><Trash2 size={15} /> <span>Supprimer</span></button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {form.open && active && (
        <BoutiqueCatalogManager
          spaceId={active.id}
          editing={form.editing}
          onClose={() => setForm({ open: false, editing: null })}
          onSaved={(message) => { setForm({ open: false, editing: null }); setNotice(message); void load(); }}
        />
      )}
    </main>
  );
}
