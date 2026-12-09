import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { appPath, currentPath, navigate, useLocationKey } from '../utils/navigation';
import { Bell, Building2, CalendarDays, ClipboardList, Compass, CreditCard, Heart, Home, Hotel, MessageCircle, Moon, MoreHorizontal, Package, PanelLeftClose, PanelLeftOpen, Settings, Store, Sun, Truck, UserPlus, UserRound, ChevronLeft } from 'lucide-react';
import { getSpaces } from '../services/professional';
import { GlobalSearch } from '../components/GlobalSearch';
import { ServerStatus } from '../components/ServerStatus';
import { MobileDock, type DockItem } from '../components/MobileDock';

type NavItem = readonly [string, string, any];
type Theme = 'light' | 'dark';

const clientNav: NavItem[] = [
  ['/app', 'Mon activité', Home], ['/mes-commandes', 'Mes commandes', Package], ['/mes-reservations', 'Mes réservations', CalendarDays], ['/mes-livraisons', 'Mes livraisons', Truck],
  ['/favoris', 'Mes favoris', Heart], ['/messages', 'Messages', MessageCircle], ['/notifications', 'Notifications', Bell], ['/mes-annonces', 'Mes annonces', ClipboardList],
  ['/profil', 'Mon profil', UserRound], ['/mon-espace', 'Mes espaces', Store],
];
const authPaths = ['/connexion', '/inscription', '/mot-de-passe-oublie', '/reset-password', '/verification-email', '/renvoyer-confirmation'];
const proGlobalPaths = ['/pro', '/mon-espace', '/pro/messages', '/pro/finances', '/pro/abonnement', '/pro/parametres'];

function isPublicPath(path: string) {
  if (authPaths.some((p) => path === p || path.startsWith(`${p}/`))) return true;
  const privatePrefixes = ['/pro', '/profil', '/panier', '/checkout', '/commande', '/messages', '/notifications', '/favoris', '/client', '/reservations', '/mon-espace', '/mes-annonces', '/mes-commandes', '/mes-reservations', '/mes-livraisons', '/app', '/activites', '/publier-annonce'];
  if (privatePrefixes.some((p) => path === p || path.startsWith(`${p}/`))) return false;
  if (path.startsWith('/livraison/') && !path.startsWith('/livraison/options')) return false;
  return true;
}

function ThemeButton({ theme, onToggle, className = '' }: { theme: Theme; onToggle: () => void; className?: string }) {
  return (
    <button type="button" className={`loka-icon-btn ${className}`.trim()} onClick={onToggle} aria-label={theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème sombre'} title={theme === 'dark' ? 'Thème clair' : 'Thème sombre'}>
      {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

function Brand() {
  return <a className="loka-brand" href={appPath('/')} aria-label="Accueil Loka"><span className="brand-mark">L</span><strong>Loka</strong></a>;
}

function PublicShell({ theme, onToggleTheme, path, children }: { theme: Theme; onToggleTheme: () => void; path: string; children?: ReactNode }) {
  const connected = Boolean(localStorage.getItem('token'));
  const dock: DockItem[] = [
    { key: 'home', label: 'Accueil', icon: Home, href: appPath('/'), active: path === '/' },
    { key: 'ads', label: 'Annonces', icon: Compass, href: appPath('/annonces'), active: path.startsWith('/annonces') || path.startsWith('/annuaire') || path === '/recherche' },
    { key: 'fav', label: 'Favoris', icon: Heart, href: appPath(connected ? '/favoris' : '/connexion'), active: false },
    { key: 'me', label: connected ? 'Mon espace' : 'Connexion', icon: UserRound, href: appPath(connected ? '/app' : '/connexion'), active: false },
  ];
  return (
    <div className="public-layout">
      <header className="loka-public-header">
        <Brand />
        <GlobalSearch className="loka-header-search" />
        <nav aria-label="Navigation publique" className="loka-public-links">
          <a href={appPath('/annonces')}>Annonces</a>
          <a href={appPath('/annuaire/boutiques')}>Boutiques</a>
          <a href={appPath('/annuaire/restaurants')}>Restaurants</a>
          <a href={appPath('/annuaire/hotels')}>Hôtels</a>
        </nav>
        <div className="loka-public-actions">
          <ThemeButton theme={theme} onToggle={onToggleTheme} />
          <a className="loka-btn-soft" href={appPath(connected ? '/app' : '/connexion')}>{connected ? 'Mon activité' : 'Connexion'}</a>
          <a className="loka-btn-primary" href={appPath(connected ? '/publier-annonce' : '/inscription')}><UserPlus size={15} />{connected ? 'Déposer une annonce' : 'Rejoindre Loka'}</a>
        </div>
      </header>
      {children}
      <footer className="public-footer"><span>© Loka</span><a href={appPath('/mon-espace')}>Vous développez une activité ? Accédez à vos espaces <UserPlus size={14} /></a></footer>
      <><ServerStatus /><MobileDock items={dock} /></>
    </div>
  );
}

function professionalNavFor(spaces: any[], selected: any): NavItem[] {
  if (spaces.length === 0) return [['/pro', 'Vue d’ensemble', Home], ['/mon-espace', 'Créer un espace', Store], ['/pro/messages', 'Messages', MessageCircle]];
  if (spaces.length > 1 && !selected) return [['/pro', 'Vue d’ensemble', Home], ['/mon-espace', 'Mes espaces', Store], ['/pro/messages', 'Messages', MessageCircle], ['/pro/finances', 'Finances', CreditCard], ['/pro/abonnement', 'Abonnement', CalendarDays], ['/pro/parametres', 'Compte & paramètres', Settings]];
  const types = selected ? [selected.type] : spaces.map((s) => s.type);
  const has = (...wanted: string[]) => types.some((t) => wanted.includes(t));
  const nav: NavItem[] = [['/pro', 'Vue d’ensemble', Home], ['/mon-espace', 'Mes espaces', Store]];
  if (has('vente', 'restauration', 'hotel')) nav.push(['/pro/catalogue', 'Catalogue / menu / hébergements', Package]);
  if (has('vente', 'restauration')) nav.push(['/pro/commandes', 'Commandes', ClipboardList]);
  if (has('restauration')) nav.push(['/pro/reservations', 'Réservations', CalendarDays]);
  if (has('hotel')) nav.push(['/pro/hotel', 'Séjours & hébergements', Hotel]);
  if (has('livraison', 'vente', 'restauration')) nav.push(['/pro/livraisons', 'Livraisons', Truck]);
  if (has('agence_livraison')) nav.push(['/pro/livraisons/agence', 'Équipe de livraison', Building2]);
  if (has('vente', 'restauration', 'hotel')) nav.push(['/pro/vitrine', 'Vitrine', Store]);
  nav.push(['/pro/messages', 'Messages', MessageCircle], ['/pro/finances', 'Finances', CreditCard], ['/pro/abonnement', 'Abonnement', CalendarDays], ['/pro/parametres', 'Compte & paramètres', Settings]);
  return nav;
}

const kindLabel = (type: string) => (type === 'vente' ? 'Boutique' : type === 'restauration' ? 'Restaurant' : type === 'hotel' ? 'Hôtel' : type === 'livraison' ? 'Livreur' : 'Agence');

export function AppShell({ children }: { children?: ReactNode }) {
  useLocationKey(); // re-render à chaque navigation interne
  const path = currentPath();
  const isPro = path.startsWith('/pro');
  const [theme, setTheme] = useState<Theme>(() => {
    try { return localStorage.getItem('loka-theme') === 'dark' ? 'dark' : 'light'; } catch { return 'light'; }
  });
  const [collapsed, setCollapsed] = useState(() => { try { return localStorage.getItem('loka-side-collapsed') === '1'; } catch { return false; } });
  const [moreOpen, setMoreOpen] = useState(false);
  const [professionalSpaces, setProfessionalSpaces] = useState<any[]>([]);
  const [selectedSpaceId, setSelectedSpaceId] = useState(() => new URLSearchParams(window.location.search).get('espaceId') || localStorage.getItem('loka-pro-space') || '');

  useEffect(() => {
    if (!isPro) return;
    const token = localStorage.getItem('token');
    if (!token) return;
    getSpaces(token).then((xs) => {
      setProfessionalSpaces(xs);
      setSelectedSpaceId((current) => {
        const queryId = new URLSearchParams(window.location.search).get('espaceId');
        const preferred = queryId || current || localStorage.getItem('loka-pro-space') || '';
        if (xs.some((x: any) => x.id === preferred)) return preferred;
        return xs.length === 1 ? xs[0].id : '';
      });
    }).catch(() => setProfessionalSpaces([]));
  }, [isPro]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('loka-theme', theme); } catch { /* stockage indisponible */ }
  }, [theme]);
  useEffect(() => { try { localStorage.setItem('loka-side-collapsed', collapsed ? '1' : '0'); } catch { /* stockage indisponible */ } }, [collapsed]);
  useEffect(() => { setMoreOpen(false); }, [path]);
  useEffect(() => {
    if (!isPro || localStorage.getItem('token')) return;
    const requested = path + window.location.search;
    window.location.replace(appPath('/connexion') + '?returnTo=' + encodeURIComponent(requested));
  }, [isPro, path]);

  const selectedSpace = useMemo(() => professionalSpaces.find((s) => s.id === selectedSpaceId) || null, [professionalSpaces, selectedSpaceId]);
  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
  const active = (href: string) => (href === '/' ? path === '/' : (href === '/app' && path === '/activites') || path === href || path.startsWith(`${href}/`));
  const nav = isPro ? professionalNavFor(professionalSpaces, selectedSpace) : clientNav;
  const hrefFor = (href: string) => {
    if (!isPro || !selectedSpaceId || proGlobalPaths.includes(href)) return appPath(href);
    const params = new URLSearchParams();
    params.set('espaceId', selectedSpaceId);
    params.set('espaceType', selectedSpace?.type || '');
    return `${appPath(href)}?${params.toString()}`;
  };
  // Le lien le plus précis gagne (ex. /pro/livraisons/agence plutôt que /pro/livraisons).
  const activeHref = nav.filter(([href]) => active(href)).sort((a, b) => b[0].length - a[0].length)[0]?.[0];
  const title = nav.find(([href]) => href === activeHref)?.[1] || (isPro ? 'Espace professionnel' : 'Mon espace');

  const chooseSpace = (id: string) => {
    setSelectedSpaceId(id);
    if (id) localStorage.setItem('loka-pro-space', id); else localStorage.removeItem('loka-pro-space');
    const next = new URL(window.location.href);
    if (id) {
      next.searchParams.set('espaceId', id);
      const space = professionalSpaces.find((x) => x.id === id);
      if (space) next.searchParams.set('espaceType', space.type);
    } else {
      next.searchParams.delete('espaceId');
      next.searchParams.delete('espaceType');
    }
    navigate(next.pathname + next.search);
  };

  if (authPaths.some((p) => path === p || path.startsWith(`${p}/`))) return <>{children}</>;
  if (isPublicPath(path)) return <PublicShell theme={theme} onToggleTheme={toggleTheme} path={path}>{children}</PublicShell>;

  const dockSource: NavItem[] = isPro ? nav.filter(([href]) => href !== '/mon-espace').slice(0, 3) : clientNav.filter(([href]) => ['/app', '/favoris', '/messages'].includes(href));
  const overflow: NavItem[] = nav.filter(([href]) => !dockSource.some((x) => x[0] === href));
  const dock: DockItem[] = [
    ...dockSource.map(([href, label, Icon]): DockItem => ({ key: href, label: label.split(' / ')[0], icon: Icon, href: hrefFor(href), active: href === activeHref })),
    { key: 'more', label: 'Plus', icon: MoreHorizontal, active: moreOpen, onClick: () => setMoreOpen((v) => !v) },
  ];

  return (
    <div className={`loka-shell ${isPro ? 'is-pro' : 'is-client'} ${collapsed ? 'is-collapsed' : ''}`}>
      <aside className="loka-side" aria-label={isPro ? 'Navigation professionnelle' : 'Navigation de votre espace'}>
        <div className="loka-side-head">
          <Brand />
          <button type="button" className="loka-icon-btn loka-side-collapse" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? 'Déplier le menu' : 'Replier le menu'} aria-expanded={!collapsed}>
            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>
        <nav className="loka-side-nav">
          {nav.map(([href, label, Icon]) => (
            <a key={href} className={`loka-side-link ${href === activeHref ? 'active' : ''}`} href={hrefFor(href)} aria-current={href === activeHref ? 'page' : undefined} title={label}>
              <Icon size={19} /><span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="loka-side-foot">
          {isPro && <a className="loka-side-link" href={appPath('/')} title="Accueil public"><ChevronLeft size={19} /><span>Accueil public</span></a>}
          <button type="button" className="loka-side-link" onClick={toggleTheme} title="Changer de thème">{theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}<span>{theme === 'dark' ? 'Thème clair' : 'Thème sombre'}</span></button>
        </div>
      </aside>

      <main className="main-content loka-main">
        <header className="loka-topbar">
          <div className="loka-topbar-title">
            <p className="eyebrow">Loka{isPro ? ' · Espace professionnel' : ' · Espace personnel'}</p>
            <h1>{title}</h1>
          </div>
          <GlobalSearch className="loka-header-search" />
          <div className="loka-topbar-actions">
            {isPro && professionalSpaces.length > 0 && (
              <label className="pro-space-context"><span>Espace actif</span>
                <select aria-label="Choisir l’espace professionnel" value={selectedSpaceId} onChange={(e) => chooseSpace(e.target.value)}>
                  <option value="">Tous mes espaces</option>
                  {professionalSpaces.map((space: any) => <option key={space.id} value={space.id}>{space.name}</option>)}
                </select>
              </label>
            )}
            {isPro && selectedSpace && <span className="pro-context-kind">{kindLabel(selectedSpace.type)}</span>}
            <ThemeButton theme={theme} onToggle={toggleTheme} className="loka-topbar-theme" />
            <a className="loka-btn-soft" href={appPath('/')}><Home size={16} /><span>Accueil</span></a>
          </div>
        </header>
        {isPro && professionalSpaces.length > 1 && !selectedSpace && <div className="pro-context-notice"><Store size={16} /> Sélectionnez un espace pour afficher les outils correspondant à votre activité.</div>}
        {children}
      </main>

      <><ServerStatus /><MobileDock items={dock} showSearch={!isPro} /></>
      {moreOpen && (
        <div className="mobile-more-menu" role="menu">
          {overflow.map(([href, label, Icon]) => <a key={href} href={hrefFor(href)} role="menuitem"><Icon size={17} />{label}</a>)}
          {isPro && <a href={appPath('/mon-espace')} role="menuitem"><Store size={17} />Mes espaces</a>}
          <button type="button" onClick={toggleTheme}>{theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}Changer de thème</button>
          <a href={appPath('/')}><Home size={17} />Retour à l’accueil</a>
        </div>
      )}
    </div>
  );
}
