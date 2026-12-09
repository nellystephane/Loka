import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { AnnonceCard, BusinessCard, FeaturedCard, RestaurantCard, HotelCard, CourierCard, ProductCard } from '../components/cards';
import { FavoriteButton } from '../components/FavoriteButton';
import { HeroCarousel, type HeroSlide } from '../components/HeroCarousel';
import type { MediaItem } from '../components/media/MediaCarousel';
import { API_BASE } from '../services/apiConfig';
import { appPath } from '../utils/navigation';

const media=(src:string,alt:string):MediaItem=>({src,alt});
const img=(x:any,fallback:string,alt:string)=>media(x?.photos?.[0]||x?.photoHero||x?.logo||x?.utilisateur?.photo||fallback,alt);
const location=(x:any)=>[x?.localisation?.quartier,x?.localisation?.ville,x?.utilisateur?.localisation?.ville,x?.zoneCouverture?.join(', '),x?.zones?.join(', ')].filter(Boolean).join(', ')||'Localisation à compléter';

function Rail({title,children,action='Voir tout',empty=false,href='/recherche'}:{title:string;children:React.ReactNode;action?:string;empty?:boolean;href?:string}){
 const hasItems=Array.isArray(children)?children.length>0:!!children;
 return <section className={`discovery-section ${empty||!hasItems?'is-empty':''}`}><div className="discovery-section-head"><div><h2>{title}</h2><p>Explorez les adresses et services disponibles sur Loka.</p></div><a className="text-action" href={appPath(href)}>{action}<ArrowRight size={16}/></a></div><div className="discovery-rail">{hasItems?children:<div className="discovery-empty"><span className="discovery-empty-icon"><Search size={18}/></span><div><strong>De nouvelles découvertes arrivent</strong><p>Essayez la recherche pour trouver ce qui vous intéresse.</p></div><a href={appPath('/recherche')}>Explorer <ArrowRight size={14}/></a></div>}</div></section>;
}

export function Home(){
 const [data,setData]=useState<any>(null),[error,setError]=useState('');
 useEffect(()=>{fetch(`${API_BASE}/api/discovery/home`).then(r=>r.json().then(b=>{if(!r.ok)throw new Error(b.message||'Découverte indisponible.');return b})).then(setData).catch(e=>{setError(e.message);setData({featured:[],rails:{}})});},[]);
 const featured=useMemo(()=>data?.featured||[],[data]);const rails=data?.rails||{};
 const slides=useMemo<HeroSlide[]>(()=>{
  const fromData:HeroSlide[]=featured.filter((x:any)=>x?._id&&(x.photoHero||x.photos?.[0]||x.logo)).slice(0,5).map((x:any)=>({id:`f-${x._id}`,kicker:x.entityType==='restaurant'?'Restaurant':x.entityType==='hotel'?'Hôtel':'Boutique',title:x.nom||x.titre||'À la une',text:x.slogan||x.description||'',image:x.photoHero||x.photos?.[0]||x.logo,href:`/${x.entityType==='restaurant'?'restaurant':x.entityType==='hotel'?'hotel':'boutique'}/${x._id}`}));
  return [...fromData,
   {id:'brand-annonce',kicker:'Annonces',title:'Publiez une annonce en quelques minutes',text:'Vendez, louez ou proposez un service près de chez vous.',href:'/publier-annonce',cta:'Déposer une annonce'},
   {id:'brand-pro',kicker:'Professionnels',title:'Ouvrez votre vitrine sur Loka',text:'Boutique, restaurant, hôtel ou livraison : un espace personnel, visible de tous.',href:'/mon-espace',cta:'Créer mon espace'}];
 },[featured]);
 const card=(x:any,i:number)=>{
  const type=x.entityType;
  const href=type==='boutique'?`/boutique/${x._id}`:type==='restaurant'?`/restaurant/${x._id}`:type==='hotel'?`/hotel/${x._id}`:type==='livreur'?`/livreur/${x._id}`:`/recherche?q=${encodeURIComponent(x.nom||'')}`;
  const common:any={key:String(x._id||i),title:x.nom||x.titre||'Activité locale',subtitle:x.slogan||x.description||'',description:x.description||'',media:[img(x,'','')],location:location(x),rating:x.noteMoyenne||0,reviewCount:x.nombreAvis||0,href,signatureColor:x.couleurPrincipale||'#007AFF',children:['boutique','restaurant','hotel','livreur'].includes(type)?<FavoriteButton type={type} targetId={String(x._id)}/>:undefined};
  if(type==='restaurant')return <RestaurantCard {...common} cuisine={x.cuisine||x.typeCuisine||'Restaurant'}/>;
  if(type==='hotel')return <HotelCard {...common} category="Hébergement"/>;
  if(type==='livreur')return <CourierCard {...common} transport={x.moyenTransport||'Livraison'} available={x.disponibilite==='en_ligne'}/>;
  return <BusinessCard {...common} category="Boutique"/>;
 };
 return <div className="home-page"><HeroCarousel slides={slides}/>{error&&<div className="commerce-inline-state error">{error}</div>}{!data?<div className="commerce-empty"><span className="section-eyebrow">Découverte</span><h3>Chargement des activités…</h3></div>:<>
  <Rail title="À découvrir" empty={!featured.length}>{featured.map((x:any,i:number)=><FeaturedCard key={x._id||i} title={x.nom||x.titre} subtitle={x.description||''} description={x.description||''} media={[img(x,'','')]} location={location(x)} rating={x.noteMoyenne||0} reviewCount={x.nombreAvis||0} badge={x.abonnementPro?.actif?'Business':'Pro'} signatureColor={x.couleurPrincipale||'#007AFF'} href={`${x.entityType==='boutique'?'/boutique':x.entityType==='restaurant'?'/restaurant':'/hotel'}/${x._id}`} children={<FavoriteButton type={x.entityType} targetId={String(x._id)}/>}/>)}</Rail>
  <Rail title="Restaurants" href="/annuaire/restaurants" empty={!(rails.restaurants||[]).length}>{(rails.restaurants||[]).slice(0,6).map((x:any,i:number)=>card({...x,entityType:'restaurant'},i))}</Rail>
  <Rail title="Boutiques" href="/annuaire/boutiques" empty={!(rails.boutiques||[]).length}>{(rails.boutiques||[]).slice(0,6).map((x:any,i:number)=>card({...x,entityType:'boutique'},i))}</Rail>
  <Rail title="Hôtels et hébergements" href="/annuaire/hotels" empty={!(rails.hotels||[]).length}>{(rails.hotels||[]).slice(0,6).map((x:any,i:number)=>card({...x,entityType:'hotel'},i))}</Rail>
  <Rail title="Livreurs indépendants" href="/annuaire/livreurs" empty={!(rails.livraison||[]).length}>{(rails.livraison||[]).slice(0,6).map((x:any,i:number)=>card({...x,entityType:'livreur'},i))}</Rail>
  <Rail title="Agences de livraison" href="/annuaire/agences" empty={!(rails.agences||[]).length}>{(rails.agences||[]).slice(0,6).map((x:any,i:number)=><BusinessCard key={x._id||i} title={x.nom||'Agence de livraison'} subtitle={x.description||''} description={x.description||''} media={[img(x,'','Agence de livraison')]} location={(x.zones||[]).join(', ')||'Zone à confirmer'} action={{label:'Voir le profil'}} href={`/agence/${x._id}`} category="Agence de livraison" children={<FavoriteButton type="agence" targetId={String(x._id)}/>}/>)}</Rail>
  <Rail title="Produits à découvrir" href="/annuaire/produits" empty={!(rails.produits||[]).length}>{(rails.produits||[]).slice(0,6).map((x:any,i:number)=><ProductCard key={x._id||i} title={x.nom||'Produit'} subtitle={x.description||''} description={x.description||''} media={[img(x,'','Produit')]} location={location(x)} price={`${Number(x.prix||0).toLocaleString('fr-FR')} FCFA`} action={{label:'Voir le produit'}} href={`/produit/${x._id}`} children={<FavoriteButton type="produit" targetId={String(x._id)}/>}/>)}</Rail>
  <Rail title="À la carte" href="/annuaire/plats" empty={!(rails.plats||[]).length}>{(rails.plats||[]).slice(0,6).map((x:any,i:number)=><ProductCard key={x._id||i} title={x.nom||'Plat'} subtitle={x.description||''} description={x.description||''} media={[img(x,'','Plat')]} location={location(x)} price={`${Number(x.prix||0).toLocaleString('fr-FR')} FCFA`} action={{label:'Découvrir'}} href={`/restaurant/${x.restaurant?._id||x.restaurant||''}`}/>)}</Rail>
  <Rail title="Promotions et sélections" href="/annuaire/promotions" empty={!(rails.promotions||[]).length}>{(rails.promotions||[]).map((x:any,i:number)=>x.entityType==='annonce'?<AnnonceCard key={x._id||i} title={x.titre||'Annonce mise en avant'} subtitle={x.categorie||''} description={x.description||''} media={[img(x,'','Annonce')]} location={[x.localisation?.quartier,x.localisation?.ville].filter(Boolean).join(', ')} category="À la une" action={{label:'Consulter'}} href={`/annonce/${x._id}`} children={<FavoriteButton type="annonce" targetId={String(x._id)}/>}/>:<ProductCard key={x._id||i} title={x.nom||'Sélection'} subtitle={x.description||''} description={x.description||''} media={[img(x,'','Produit')]} location={location(x)} price={`${Number(x.prix||0).toLocaleString('fr-FR')} FCFA`} action={{label:'Voir'}} href={x.entityType==='plat'?`/restaurant/${x.restaurant?._id||x.restaurant||''}`:`/produit/${x._id}`} children={x.entityType==='produit'?<FavoriteButton type="produit" targetId={String(x._id)}/>:undefined}/>)}</Rail>
  <Rail title="Annonces récentes" action="Toutes les annonces" href="/annonces" empty={!(rails.annonces_recentes||[]).length}>{(rails.annonces_recentes||[]).slice(0,6).map((a:any,i:number)=><AnnonceCard key={a._id||i} title={a.titre||a.nom||'Annonce'} subtitle={a.categorie||''} description={a.description||''} media={[img(a,'','Annonce')]} location={[a.localisation?.quartier,a.localisation?.ville,a.quartier,a.ville].filter(Boolean).join(', ')||'Localisation non renseignée'} category={a.categorie||'Annonce'} action={{label:'Consulter'}} href={`/annonce/${a._id}`} children={<FavoriteButton type="annonce" targetId={String(a._id)}/>}/>)}</Rail>
 </>}</div>;
}
