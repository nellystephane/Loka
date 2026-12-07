import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { appPath } from '../utils/navigation';
import { Bell, CalendarDays, ChevronLeft, ClipboardList, CreditCard, Heart, Home, MessageCircle, Moon, MoreHorizontal, Package, Search, Settings, Sun, Truck, UserRound, Store, UserPlus, Hotel, Building2 } from 'lucide-react';
import { getSpaces } from '../services/professional';

type NavItem=readonly [string,string,any];
const clientNav:NavItem[]=[
 ['/app','Mon activité',Home],['/mes-commandes','Mes commandes',Package],['/mes-reservations','Mes réservations',CalendarDays],['/mes-livraisons','Mes livraisons',Truck],['/favoris','Mes favoris',Heart],['/messages','Messages',MessageCircle],['/notifications','Notifications',Bell],['/mes-annonces','Mes annonces',ClipboardList],['/profil','Mon profil',UserRound],['/mon-espace','Mes espaces',Store]
];
const authPaths=['/connexion','/inscription','/mot-de-passe-oublie','/reset-password','/verification-email','/renvoyer-confirmation'];
function isPublicPath(path:string){
 if(authPaths.some(p=>path===p||path.startsWith(`${p}/`)))return true;
 const privatePrefixes=['/pro','/profil','/panier','/checkout','/commande','/messages','/notifications','/favoris','/client','/reservations','/mon-espace','/mes-annonces','/mes-commandes','/mes-reservations','/mes-livraisons','/app','/activites'];
 if(privatePrefixes.some(p=>path===p||path.startsWith(`${p}/`)))return false;
 if(path.startsWith('/livraison/')&&!path.startsWith('/livraison/options'))return false;
 return true;
}
function PublicHeader({theme,onToggleTheme}:{theme:'light'|'dark';onToggleTheme:()=>void}){
 const connected=Boolean(localStorage.getItem('token'));
 return <><header className="public-header"><a className="public-brand" href={appPath('/')}><span className="brand-mark">L</span><strong>Loka</strong></a><nav aria-label="Navigation publique"><a href={appPath('/recherche')}>Explorer</a><a href={appPath('/annonces')}>Annonces</a><a href={appPath('/annuaire/boutiques')}>Boutiques</a><a href={appPath('/annuaire/restaurants')}>Restaurants</a><a href={appPath('/annuaire/hotels')}>Hôtels</a>{connected&&<><a href={appPath('/favoris')}>Favoris</a><a href={appPath('/messages')}>Messages</a></>}<button type="button" className="public-theme-toggle" onClick={onToggleTheme} aria-label={theme==='dark'?'Activer le thème clair':'Activer le thème sombre'} title={theme==='dark'?'Mode clair':'Mode sombre'}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}</button><a className="public-header-cta" href={appPath(connected?'/app':'/connexion')}>{connected?'Mon activité':'Connexion'}</a><a className="public-header-publish" href={appPath(connected?'/publier-annonce':'/inscription')}><UserPlus size={15}/>{connected?'Déposer une annonce':'Rejoindre Loka'}</a></nav><button type="button" className="public-mobile-theme-toggle" onClick={onToggleTheme} aria-label={theme==='dark'?'Activer le thème clair':'Activer le thème sombre'}>{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button></header><nav className="public-mobile-nav" aria-label="Navigation mobile"><a href={appPath('/')}><Home size={19}/><span>Accueil</span></a><a href={appPath('/recherche')}><Search size={19}/><span>Explorer</span></a><a href={appPath(connected?'/favoris':'/connexion')}><Heart size={19}/><span>Favoris</span></a><a href={appPath(connected?'/messages':'/connexion')}><MessageCircle size={19}/><span>Messages</span></a><a href={appPath(connected?'/app':'/connexion')}><UserRound size={19}/><span>Profil</span></a></nav></>;
}
function professionalNavFor(spaces:any[],selected:any):NavItem[]{
 if(spaces.length===0)return [['/pro','Vue d’ensemble',Home],['/mon-espace','Créer un espace',Store],['/pro/messages','Messages',MessageCircle]];
 if(spaces.length>1&&!selected)return [['/pro','Vue d’ensemble',Home],['/mon-espace','Mes espaces',Store],['/pro/messages','Messages',MessageCircle],['/pro/finances','Finances',CreditCard],['/pro/abonnement','Abonnement',CalendarDays],['/pro/parametres','Compte & paramètres',Settings]];
 const types=selected?[selected.type]:spaces.map(s=>s.type);const has=(...wanted:string[])=>types.some(t=>wanted.includes(t));
 const nav:NavItem[]=[['/pro','Vue d’ensemble',Home],['/mon-espace','Mes espaces',Store]];
 if(has('vente','restauration','hotel'))nav.push(['/pro/catalogue','Catalogue / menu / hébergements',Package]);
 if(has('vente','restauration'))nav.push(['/pro/commandes','Commandes',ClipboardList]);
 if(has('restauration'))nav.push(['/pro/reservations','Réservations',CalendarDays]);
 if(has('hotel'))nav.push(['/pro/hotel','Séjours & hébergements',Hotel]);
 if(has('livraison','vente','restauration'))nav.push(['/pro/livraisons','Livraisons',Truck]);
 if(has('agence_livraison'))nav.push(['/pro/livraisons/agence','Équipe de livraison',Building2]);
 if(has('vente','restauration','hotel'))nav.push(['/pro/vitrine','Vitrine',Store]);
 nav.push(['/pro/messages','Messages',MessageCircle],['/pro/finances','Finances',CreditCard],['/pro/abonnement','Abonnement',CalendarDays],['/pro/parametres','Compte & paramètres',Settings]);
 return nav;
}
export function AppShell({children}:{children?:ReactNode}){
 const path=window.location.pathname.replace(/^\/Loka(?=\/|$)/,'')||'/';const isPro=path.startsWith('/pro');
 const [theme,setTheme]=useState<'light'|'dark'>(()=>localStorage.getItem('loka-theme')==='dark'?'dark':'light');
 const [moreOpen,setMoreOpen]=useState(false);const [professionalSpaces,setProfessionalSpaces]=useState<any[]>([]);const [spacesLoaded,setSpacesLoaded]=useState(false);
 const [selectedSpaceId,setSelectedSpaceId]=useState(()=>new URLSearchParams(window.location.search).get('espaceId')||localStorage.getItem('loka-pro-space')||'');
 useEffect(()=>{if(!isPro)return;const token=localStorage.getItem('token');if(!token){setSpacesLoaded(true);return;}getSpaces(token).then(xs=>{setProfessionalSpaces(xs);setSelectedSpaceId(current=>{const queryId=new URLSearchParams(window.location.search).get('espaceId');const preferred=queryId||current||localStorage.getItem('loka-pro-space')||'';if(xs.some((x:any)=>x.id===preferred))return preferred;return xs.length===1?xs[0].id:'';});}).catch(()=>setProfessionalSpaces([])).finally(()=>setSpacesLoaded(true));},[isPro]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('loka-theme',theme);},[theme]);
 useEffect(()=>{if(!isPro||localStorage.getItem('token'))return;const requested=path+window.location.search;window.location.replace(appPath('/connexion')+'?returnTo='+encodeURIComponent(requested));},[isPro,path]);
 const selectedSpace=useMemo(()=>professionalSpaces.find(s=>s.id===selectedSpaceId)||null,[professionalSpaces,selectedSpaceId]);
 const toggleTheme=()=>setTheme(t=>t==='dark'?'light':'dark');
 const active=(href:string)=>href==='/'?path==='/':(href==='/app'&&path==='/activites')||path===href||path.startsWith(`${href}/`);
 const nav=isPro?professionalNavFor(professionalSpaces,selectedSpace):clientNav;
 const proHref=(href:string)=>{if(!isPro||!selectedSpaceId||['/pro','/mon-espace','/pro/messages','/pro/finances','/pro/abonnement','/pro/parametres'].includes(href))return appPath(href);const params=new URLSearchParams();params.set('espaceId',selectedSpaceId);params.set('espaceType',selectedSpace?.type||'');return `${appPath(href)}?${params.toString()}`;};
 const title=isPro?(nav.find(([href])=>active(href))?.[1]||'Espace professionnel'):(nav.find(([href])=>active(href))?.[1]||'Mon espace');
 const chooseSpace=(id:string)=>{setSelectedSpaceId(id);if(id)localStorage.setItem('loka-pro-space',id);else localStorage.removeItem('loka-pro-space');const next=new URL(window.location.href);if(id){next.searchParams.set('espaceId',id);const space=professionalSpaces.find(s=>s.id===id);if(space)next.searchParams.set('espaceType',space.type);}else{next.searchParams.delete('espaceId');next.searchParams.delete('espaceType');}window.location.href=next.pathname+next.search;};
 if(authPaths.some(p=>path===p||path.startsWith(`${p}/`)))return <>{children}</>;
 if(isPublicPath(path))return <div className="public-layout"><PublicHeader theme={theme} onToggleTheme={toggleTheme}/>{children}<footer className="public-footer"><span>© Loka</span><a href={appPath('/mon-espace')}>Vous développez une activité ? Accédez à vos espaces <UserPlus size={14}/></a></footer></div>;
 const mobilePrimary=isPro?nav.filter(([href])=>href!=='/mon-espace').slice(0,4):clientNav.filter(([href])=>['/app','/mes-commandes','/favoris','/messages'].includes(href));
 const mobileMore=isPro?nav.filter(([href])=>!mobilePrimary.some(x=>x[0]===href)):clientNav.filter(([href])=>!mobilePrimary.some(x=>x[0]===href));
 return <div className={`app-shell ${isPro?'app-shell-pro':'app-shell-client'}`}>
  <aside className="sidebar" aria-label={isPro?'Navigation professionnelle':'Navigation de votre espace'}><a className="brand" href={appPath('/')} aria-label="Retour à l’accueil Loka"><span className="brand-mark">L</span><span>Loka</span></a><nav className="side-nav">{nav.map(([href,label,Icon])=><a key={href} className={`nav-item ${active(href)?'active':''}`} href={isPro?proHref(href):appPath(href)} aria-current={active(href)?'page':undefined} title={label}><Icon size={18}/><span>{label}</span></a>)}</nav>{isPro&&<a className="side-back-link" href={appPath('/')}><ChevronLeft size={15}/> Accueil public</a>}<button className="theme-toggle sidebar-theme-toggle" onClick={toggleTheme} aria-label={theme==='dark'?'Activer le thème clair':'Activer le thème sombre'}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}<span>{theme==='dark'?'Mode clair':'Mode sombre'}</span></button></aside>
  <main className="main-content"><header className="topbar"><div><p className="eyebrow">Loka{isPro?' · Espace professionnel':' · Espace personnel'}</p><h1>{title}</h1></div><div className="top-actions">{isPro&&professionalSpaces.length>0&&<label className="pro-space-context"><span>Espace actif</span><select aria-label="Choisir l’espace professionnel" value={selectedSpaceId} onChange={e=>chooseSpace(e.target.value)}><option value="">Tous mes espaces</option>{professionalSpaces.map((space:any)=><option key={space.id} value={space.id}>{space.name}</option>)}</select></label>}{isPro&&selectedSpace&&<span className="pro-context-kind">{selectedSpace.type==='vente'?'Boutique':selectedSpace.type==='restauration'?'Restaurant':selectedSpace.type==='hotel'?'Hôtel':selectedSpace.type==='livraison'?'Livreur':'Agence'}</span>}<button className="theme-toggle" onClick={toggleTheme} aria-label={theme==='dark'?'Activer le thème clair':'Activer le thème sombre'}>{theme==='dark'?<Sun size={17}/>:<Moon size={17}/>}<span>{theme==='dark'?'Mode clair':'Mode sombre'}</span></button><a className="topbar-home-link" href={appPath('/')} aria-label="Retour à l’accueil Loka"><Home size={17}/><span>Accueil</span></a></div></header>{isPro&&professionalSpaces.length>1&&!selectedSpace&&<div className="pro-context-notice"><Store size={16}/> Sélectionnez un espace pour afficher les outils correspondant à votre activité.</div>}{children}</main>
  <nav className="mobile-nav" aria-label={isPro?'Navigation professionnelle mobile':'Navigation personnelle mobile'}>{mobilePrimary.map(([href,label,Icon])=><a key={href} className={`mobile-nav-item ${active(href)?'active':''}`} href={isPro?proHref(href):appPath(href)} aria-current={active(href)?'page':undefined}><Icon size={20}/><span>{label.length>13?label.split(' / ')[0]:label}</span></a>)}<button className={`mobile-nav-item ${moreOpen?'active':''}`} onClick={()=>setMoreOpen(v=>!v)} aria-expanded={moreOpen}><MoreHorizontal size={20}/><span>Plus</span></button></nav>
  {moreOpen&&<div className="mobile-more-menu" role="menu">{mobileMore.map(([href,label,Icon])=><a key={href} href={isPro?proHref(href):appPath(href)} role="menuitem"><Icon size={17}/>{label}</a>)}{isPro&&<a href={appPath('/mon-espace')} role="menuitem"><Store size={17}/>Mes espaces</a>}<button onClick={toggleTheme}><Moon size={17}/>Changer de thème</button><a href={appPath('/')}><Home size={17}/>Retour à l’accueil</a></div>}
 </div>;
}
