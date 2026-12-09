import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Clock3, Globe, Mail, MapPin, MessageCircle, Phone, Star } from 'lucide-react';
import { Button } from '../primitives';
import { ShareButton } from '../share/ShareButton';
import { FavoriteButton } from '../FavoriteButton';
import { StorefrontProductQuickView, type StorefrontProduct } from './StorefrontProductQuickView';
import { createConversation } from '../../services/messages';
import { appPath, navigate } from '../../utils/navigation';

export type StorefrontType = 'boutique' | 'restaurant' | 'hotel';
type Layout = 'editorial' | 'catalogue' | 'experience' | 'premium' | 'minimal';
type Plan = 'starter' | 'pro' | 'business';

export type StorefrontTemplate = {
  id: string;
  label: string;
  family: string;
  minimumPlan: Plan;
  description: string;
  layout: Layout;
};

/** Même règle que server/utils/templates.js, pour afficher les verrous sans appel réseau. */
function planFor(id: string): Plan {
  if (/(business|luxury|premium|immersive|magazine|gallery|escape|experience|brand)/.test(id)) return 'business';
  if (/(editorial|lifestyle|story|night|resort|boutique|fleet|logistics|portfolio|personal)/.test(id)) return 'pro';
  return 'starter';
}

type Def = [id: string, label: string, layout: Layout, description: string];
const defs: Record<StorefrontType, Def[]> = {
  boutique: [
    ['boutique_minimal', 'Minimal', 'minimal', 'Lecture rapide, catalogue clair et parcours direct.'],
    ['boutique_catalogue', 'Catalogue', 'catalogue', 'Les produits passent au premier plan.'],
    ['boutique_compact', 'Compact', 'catalogue', 'Grille dense pour les grands catalogues.'],
    ['boutique_editorial', 'Editorial', 'editorial', 'Une vitrine plus narrative pour raconter la sélection.'],
    ['boutique_lifestyle', 'Lifestyle', 'experience', 'Images grand format et collections immersives.'],
    ['boutique_brand', 'Brand', 'premium', 'Une présentation de marque plus complète.'],
    ['boutique_magazine', 'Magazine', 'editorial', 'Mise en page de magazine, textes et visuels équilibrés.'],
    ['boutique_immersive', 'Immersive', 'experience', 'Grand média d’ouverture et collections.'],
  ],
  restaurant: [
    ['restaurant_bistro', 'Bistro', 'minimal', 'Menu et informations essentiels immédiatement visibles.'],
    ['restaurant_menu', 'Menu', 'catalogue', 'La carte devient le point central.'],
    ['restaurant_urban', 'Urban', 'catalogue', 'Carte dense et contemporaine.'],
    ['restaurant_gastronomie', 'Gastronomie', 'editorial', 'Histoire de la maison et carte en lecture éditoriale.'],
    ['restaurant_story', 'Story', 'editorial', 'Raconter la maison avant la carte.'],
    ['restaurant_night', 'Night', 'premium', 'Ambiance soirée, contrastes marqués.'],
    ['restaurant_experience', 'Experience', 'experience', 'Orientée expérience et réservation.'],
    ['restaurant_premium', 'Premium', 'premium', 'Présentation haut de gamme.'],
  ],
  hotel: [
    ['hotel_minimal', 'Minimal', 'minimal', 'Présentation simple des chambres et services.'],
    ['hotel_business', 'Business', 'catalogue', 'Informations et réservation au premier plan.'],
    ['hotel_boutique', 'Boutique', 'editorial', 'Galerie et identité de l’établissement.'],
    ['hotel_heritage', 'Heritage', 'editorial', 'Mise en avant du lieu et de son histoire.'],
    ['hotel_resort', 'Resort', 'experience', 'Séjour et équipements en vedette.'],
    ['hotel_luxury', 'Luxury', 'premium', 'Expérience visuelle haut de gamme.'],
    ['hotel_gallery', 'Gallery', 'experience', 'Galerie photo pleine largeur.'],
    ['hotel_escape', 'Escape', 'experience', 'Ambiance évasion, visuel dominant.'],
  ],
};
const familyLabel: Record<StorefrontType, string> = { boutique: 'Boutique', restaurant: 'Restaurant', hotel: 'Hôtel' };

const templates: Record<StorefrontType, StorefrontTemplate[]> = {
  boutique: defs.boutique.map(([id, label, layout, description]) => ({ id, label, layout, description, family: 'Boutique', minimumPlan: planFor(id) })),
  restaurant: defs.restaurant.map(([id, label, layout, description]) => ({ id, label, layout, description, family: 'Restaurant', minimumPlan: planFor(id) })),
  hotel: defs.hotel.map(([id, label, layout, description]) => ({ id, label, layout, description, family: 'Hôtel', minimumPlan: planFor(id) })),
};

export function getStorefrontTemplates(type: StorefrontType) {
  return templates[type];
}

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const toMinutes = (value: unknown) => {
  const match = String(value || '').match(/^(\d{1,2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
};
/** true/false si les horaires permettent de conclure, sinon null (aucune pastille affichée). */
function openState(horaires: unknown): boolean | null {
  if (!Array.isArray(horaires) || !horaires.length) return null;
  const now = new Date();
  const today = DAYS[now.getDay()];
  const row = horaires.find((h: any) => String(h?.jour || '').toLowerCase() === today);
  if (!row) return null;
  if (row.ferme) return false;
  const open = toMinutes(row.ouverture);
  const close = toMinutes(row.fermeture);
  if (open === null || close === null) return null;
  const minutes = now.getHours() * 60 + now.getMinutes();
  return close > open ? minutes >= open && minutes < close : minutes >= open || minutes < close;
}

/** Horaires lisibles : tableau (boutique, restaurant) ou objet check-in/check-out (hôtel). */
function formatStoreHours(value: any): string[] {
  if (Array.isArray(value)) {
    return value
      .filter((h: any) => h?.ferme || h?.ouverture || h?.fermeture)
      .map((h: any) => `${String(h.jour || '').replace(/^./, (c: string) => c.toUpperCase())} : ${h.ferme ? 'Fermé' : `${h.ouverture} – ${h.fermeture}`}`);
  }
  if (value && typeof value === 'object' && (value.checkIn || value.checkOut)) {
    return [`Arrivée ${value.checkIn || '—'} · Départ ${value.checkOut || '—'}${value.accueil24h24 ? ' · Accueil 24 h/24' : ''}`];
  }
  return [];
}

const money = (value: number, suffix = '') => `${new Intl.NumberFormat('fr-FR').format(value)} FCFA${suffix}`;

export function StorefrontRenderer({
  type,
  templateId,
  preview = false,
  accent = '#007AFF',
  secondary,
  background,
  data,
}: {
  type: StorefrontType;
  templateId?: string;
  preview?: boolean;
  accent?: string;
  secondary?: string;
  background?: string;
  data?: any;
  /** Conservé pour compatibilité : le rendu est toujours alimenté par les données réelles. */
  adaptiveOnly?: boolean;
}) {
  const [selectedProduct, setSelectedProduct] = useState<StorefrontProduct | null>(null);
  const [activeCategory, setActiveCategory] = useState('');
  const [activeTab, setActiveTab] = useState('catalogue');

  const source = data?.espace || data || null;
  const list = getStorefrontTemplates(type);
  const template = list.find((entry) => entry.id === templateId) ?? list[0];

  const rawProducts: any[] = useMemo(() => source?.produits || source?.plats || source?.hebergements || [], [source]);
  const categories = useMemo(() => {
    const seen = new Set<string>();
    rawProducts.forEach((p) => { const c = String(p?.categorie || p?.type || '').trim(); if (c) seen.add(c); });
    return [...seen];
  }, [rawProducts]);
  const visibleProducts = useMemo(
    () => (activeCategory ? rawProducts.filter((p) => String(p?.categorie || p?.type || '').trim() === activeCategory) : rawProducts),
    [rawProducts, activeCategory],
  );

  useEffect(() => { setActiveCategory(''); }, [type, source?._id]);

  if (!source) {
    return <div className="commerce-empty storefront-no-data"><span className="section-eyebrow">Vitrine</span><h3>Vitrine indisponible</h3><p>Les données de cet espace n’ont pas pu être chargées.</p></div>;
  }

  const name = source.nom || 'Espace Loka';
  const photos: string[] = (Array.isArray(source.photos) ? source.photos : []).filter(Boolean);
  const cover = source.photoHero || source.banniere || photos[0] || '';
  const logo = source.logo || '';
  const location = [source.localisation?.quartier, source.localisation?.ville].filter(Boolean).join(', ');
  const fullAddress = [source.localisation?.adresse, source.localisation?.details, source.localisation?.quartier, source.localisation?.arrondissement, source.localisation?.ville, source.localisation?.pays].filter(Boolean).join(', ');
  const contact = source.contact || {};
  const safeSiteUrl = /^https?:\/\//i.test(String(contact.siteWeb || '')) ? String(contact.siteWeb) : '';
  const hourLines = formatStoreHours(source.horaires);
  const isOpen = type === 'hotel' ? null : openState(source.horaires);
  const rating = Number(source.noteMoyenne || 0);
  const reviews = Number(source.nombreAvis || 0);
  const description = source.description || source.histoire || '';
  const targetId = String(source._id || source.id || '');
  const sectionLabel = type === 'restaurant' ? 'Menu' : type === 'hotel' ? 'Chambres' : 'Catalogue';
  // Les couleurs par défaut de l'éditeur (#1C1C1E / #FFFFFF) ne sont pas appliquées :
  // la vitrine suit alors le thème clair ou sombre du visiteur.
  const customInk = secondary && secondary.toUpperCase() !== '#1C1C1E' ? secondary : undefined;
  const customBg = background && background.toUpperCase() !== '#FFFFFF' ? background : undefined;
  const style = { '--sf-accent': accent, ...(customInk ? { '--sf-ink': customInk } : {}), ...(customBg ? { '--sf-bg': customBg, padding: 16 } : {}) } as CSSProperties;

  const contactOwner = async () => {
    const token = localStorage.getItem('token');
    const owner = source?.proprietaire?._id || source?.proprietaire;
    if (!token) { navigate(appPath(`/connexion?returnTo=${encodeURIComponent(window.location.pathname.replace(/^\/Loka/, ''))}`)); return; }
    if (!owner) return;
    try {
      const c = await createConversation(String(owner), { type, id: targetId, titre: name }, token);
      navigate(appPath(`/messages?conversationId=${c._id}`));
    } catch {
      navigate(appPath(`/messages?destinataireId=${encodeURIComponent(String(owner))}&contextType=${type}&contextId=${encodeURIComponent(targetId)}&contextTitle=${encodeURIComponent(name)}`));
    }
  };

  const scrollTo = (id: string) => {
    setActiveTab(id);
    const el = document.getElementById(`sf-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const toProduct = (m: any, i: number): StorefrontProduct => {
    const image = m.photos?.[0] || m.image || '';
    const productName = m.nom || m.name || `${sectionLabel} ${i + 1}`;
    const priceValue = m.prix ?? m.prixParNuit;
    return {
      id: String(m._id || m.id || i),
      name: productName,
      category: m.categorie || m.type || sectionLabel,
      price: typeof priceValue === 'number' ? money(priceValue, type === 'hotel' ? ' / nuit' : '') : 'Prix à consulter',
      image,
      alt: productName,
      description: m.description || '',
      colors: [], sizes: [],
      details: type === 'hotel' ? [] : [
        { label: 'Livraison', value: m.livraisonPossible === false ? 'Retrait uniquement' : m.livraisonGratuite ? 'Livraison gratuite' : 'Livraison payante' },
        { label: 'Paiement', value: m.paiementALaLivraisonPossible ? 'Espèces à la livraison' : 'Paiement en ligne' },
      ],
      ingredients: m.ingredients || undefined,
      commerceType: type === 'boutique' ? 'boutique' : type === 'restaurant' ? 'restaurant' : undefined,
      produitId: type === 'boutique' ? String(m._id || '') : undefined,
      platId: type === 'restaurant' ? String(m._id || '') : undefined,
      boutiqueId: type === 'boutique' ? targetId : undefined,
      restaurantId: type === 'restaurant' ? targetId : undefined,
      seller: name,
      unitPrice: typeof priceValue === 'number' ? priceValue : 0,
      livraisonPossible: m.livraisonPossible !== false,
      livraisonGratuite: !!m.livraisonGratuite,
      paiementALaLivraisonPossible: !!m.paiementALaLivraisonPossible,
    };
  };

  const hasInfo = Boolean(fullAddress || contact.telephone || contact.email || safeSiteUrl || hourLines.length);
  const tabs = [
    { id: 'catalogue', label: sectionLabel },
    ...(description ? [{ id: 'apropos', label: 'À propos' }] : []),
    ...(photos.length > 1 ? [{ id: 'galerie', label: 'Galerie' }] : []),
    ...(hasInfo ? [{ id: 'infos', label: 'Informations pratiques' }] : []),
  ];

  return (
    <div className={`sf sf-${template.layout}`} data-template={template.id} style={style}>
      <section className="sf-hero">
        {cover ? <img className="sf-cover" src={cover} alt={name} /> : <div className="sf-cover sf-cover-empty" aria-hidden="true" />}
        <div className="sf-hero-shade" />
        <div className="sf-hero-body">
          <div className="sf-hero-identity">
            {logo ? <img className="sf-logo" src={logo} alt="" /> : <span className="sf-logo sf-logo-fallback">{name.slice(0, 1).toUpperCase()}</span>}
            <div>
              <div className="sf-chips">
                <span className="sf-chip">{familyLabel[type]}</span>
                {isOpen !== null && <span className={`sf-chip ${isOpen ? 'sf-chip-open' : 'sf-chip-closed'}`}>{isOpen ? 'Ouvert' : 'Fermé'}</span>}
                {reviews > 0 && <span className="sf-chip"><Star size={12} fill="currentColor" /> {rating.toFixed(1)} · {reviews} avis</span>}
              </div>
              <h2>{name}</h2>
              {(source.slogan || location) && <p>{source.slogan || location}</p>}
            </div>
          </div>
          {!preview && (
            <div className="sf-hero-actions">
              {type === 'restaurant' && <Button onClick={() => navigate(appPath(`/restaurant/${targetId}/reserver`))}>Réserver une table</Button>}
              {type === 'hotel' && <Button onClick={() => navigate(appPath(`/hotel/${targetId}/reserver`))}>Réserver un séjour</Button>}
              <Button variant="secondary" onClick={contactOwner}><MessageCircle size={16} /> Contacter</Button>
              <ShareButton title={name} text={description} className="button button-secondary" />
              {targetId && <FavoriteButton type={type} targetId={targetId} label />}
            </div>
          )}
        </div>
      </section>

      <nav className="sf-tabs" aria-label="Sections de la vitrine">
        {tabs.map((tab) => <button key={tab.id} type="button" className={activeTab === tab.id ? 'active' : ''} onClick={() => scrollTo(tab.id)}>{tab.label}</button>)}
      </nav>

      {description && (template.layout === 'editorial' || template.layout === 'premium') && (
        <section className="sf-intro"><h3>{source.slogan || name}</h3><p>{description}</p></section>
      )}

      <section className="sf-section" id="sf-catalogue">
        <header className="sf-section-head">
          <h3>{sectionLabel}</h3>
          {categories.length > 1 && (
            <div className="sf-filters" role="tablist" aria-label="Catégories">
              <button type="button" className={!activeCategory ? 'active' : ''} onClick={() => setActiveCategory('')}>Tout</button>
              {categories.map((c) => <button key={c} type="button" className={activeCategory === c ? 'active' : ''} onClick={() => setActiveCategory(c)}>{c}</button>)}
            </div>
          )}
        </header>
        {visibleProducts.length === 0 ? (
          <div className="sf-empty"><strong>Le {sectionLabel.toLowerCase()} est en cours de préparation.</strong><span>Revenez bientôt ou contactez directement l’établissement.</span></div>
        ) : (
          <div className="sf-grid">
            {visibleProducts.map((m, i) => {
              const product = toProduct(m, i);
              return (
                <article key={String(m._id || i)} className="sf-card" role="button" tabIndex={0} onClick={() => setSelectedProduct(product)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedProduct(product); } }}>
                  {product.image ? <img src={product.image} alt={product.alt} loading="lazy" /> : <div className="sf-card-empty">{product.name}</div>}
                  <div className="sf-card-shade" />
                  <div className="sf-card-body">
                    <div className="sf-chips">
                      <span className="sf-chip">{product.category}</span>
                      {m.livraisonGratuite && <span className="sf-chip">Livraison gratuite</span>}
                    </div>
                    <strong>{product.name}</strong>
                    <b>{product.price}</b>
                    <span className="sf-more">Voir plus →</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {description && (
        <section className="sf-section" id="sf-apropos"><header className="sf-section-head"><h3>À propos</h3></header><p className="sf-text">{description}</p></section>
      )}

      {photos.length > 1 && (
        <section className="sf-section" id="sf-galerie">
          <header className="sf-section-head"><h3>Galerie</h3></header>
          <div className="sf-gallery">{photos.slice(0, 8).map((src, i) => <img key={src + i} src={src} alt={`${name} — photo ${i + 1}`} loading="lazy" />)}</div>
        </section>
      )}

      {hasInfo && (
        <section className="sf-section" id="sf-infos">
          <header className="sf-section-head"><h3>Informations pratiques</h3></header>
          <div className="sf-info-grid">
            {fullAddress && <p><MapPin size={17} /><span>{fullAddress}</span></p>}
            {contact.telephone && <p><Phone size={17} /><a href={`tel:${String(contact.telephone).replace(/[^+\d]/g, '')}`}>{contact.telephone}</a></p>}
            {contact.email && <p><Mail size={17} /><a href={`mailto:${contact.email}`}>{contact.email}</a></p>}
            {safeSiteUrl && <p><Globe size={17} /><a href={safeSiteUrl} target="_blank" rel="noreferrer">Site web</a></p>}
            {hourLines.map((line) => <p key={line}><Clock3 size={17} /><span>{line}</span></p>)}
            {type === 'restaurant' && (source.serviceSurPlace || source.serviceAEmporter) && <p><span>Services : {[source.serviceSurPlace ? 'Sur place' : '', source.serviceAEmporter ? 'À emporter' : ''].filter(Boolean).join(' · ')}</span></p>}
            {type === 'hotel' && Array.isArray(source.services) && source.services.length > 0 && <p><span>Services : {source.services.join(' · ')}</span></p>}
            {type === 'hotel' && Array.isArray(source.equipements) && source.equipements.length > 0 && <p><span>Équipements : {source.equipements.join(' · ')}</span></p>}
          </div>
          {type === 'hotel' && source.politiques && Object.values(source.politiques).some(Boolean) && (
            <div className="sf-policies"><strong>Conditions de séjour</strong>{Object.entries({ annulation: 'Annulation', enfants: 'Enfants', animaux: 'Animaux', fumeurs: 'Tabac', notes: 'Informations' }).map(([key, label]) => source.politiques[key] && <p key={key}><b>{label} :</b> {String(source.politiques[key])}</p>)}</div>
          )}
        </section>
      )}

      <StorefrontProductQuickView product={selectedProduct} open={Boolean(selectedProduct)} onClose={() => setSelectedProduct(null)} theme="neutral" preview={preview} />
    </div>
  );
}
