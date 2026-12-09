import { useEffect,useState } from 'react';
import { Search as SearchIcon } from 'lucide-react';
import { BusinessCard,RestaurantCard,HotelCard,CourierCard,AnnonceCard,ProductCard } from '../components/cards';
import { FavoriteButton } from '../components/FavoriteButton';
import { API_BASE } from '../services/apiConfig';
import { appPath, navigate } from '../utils/navigation';
const media=(x:any)=>[{src:x?.photos?.[0]||x?.photoHero||x?.logo||x?.utilisateur?.photo||'',alt:x?.nom||x?.titre||'Résultat'}];
export function SearchPage(){
 const q=new URLSearchParams(location.search).get('q')||'';
 const [value,setValue]=useState(q),[results,setResults]=useState<any[]>([]),[loading,setLoading]=useState(Boolean(q)),[error,setError]=useState('');
 useEffect(()=>{if(!q){setLoading(false);return;}setLoading(true);setError('');fetch(`${API_BASE}/api/recherche?q=${encodeURIComponent(q)}`).then(r=>r.json().then(b=>{if(!r.ok)throw new Error(b.message||'Recherche indisponible.');return b})).then(b=>setResults(b.results||[])).catch(e=>setError(e.message)).finally(()=>setLoading(false));},[q]);
 function submit(){navigate(appPath(`/recherche?q=${encodeURIComponent(value.trim())}`))}
 return <main className="search-page"><header className="search-page-header"><span className="section-eyebrow">Recherche</span><h1>Trouvez ce que vous cherchez.</h1><div className="search-page-form"><SearchIcon size={18}/><input autoFocus={!q} value={value} onChange={e=>setValue(e.target.value)} onKeyDown={e=>e.key==='Enter'&&submit()} placeholder="Boutique, restaurant, hôtel, produit, annonce…"/><button className="button button-primary" onClick={submit}>Rechercher</button></div>{q&&<p>{loading?'Recherche en cours…':`${results.length} résultat(s) pour « ${q} »`}</p>}</header>
 {error&&<div className="commerce-inline-state error">{error}</div>}{loading?<div className="commerce-empty"><SearchIcon size={24}/><h3>Recherche en cours…</h3></div>:q&&!results.length?<div className="commerce-empty"><h3>Aucun résultat</h3><p>Essayez un autre terme ou explorez les catégories.</p><a className="button button-secondary" href={appPath('/')}>Découvrir</a></div>:<section className="search-results-grid">{results.map((x:any,i:number)=>{
  const type=x.entityType;
  const href=type==='boutique'?`/boutique/${x._id}`:type==='restaurant'?`/restaurant/${x._id}`:type==='hotel'?`/hotel/${x._id}`:type==='annonce'?`/annonce/${x._id}`:type==='produit'?`/produit/${x._id}`:type==='livreur'?`/livreur/${x._id}`:type==='agence'?`/agence/${x._id}`:type==='plat'?`/restaurant/${x.restaurant?._id||x.restaurant||''}`:`/recherche?q=${encodeURIComponent(x.nom||'')}`;
  const favoriteType:any=({boutique:'boutique',restaurant:'restaurant',hotel:'hotel',annonce:'annonce',produit:'produit',livreur:'livreur',agence:'agence'} as Record<string,string>)[type];
  const common:any={key:x._id||i,title:x.nom||x.titre||'Résultat',subtitle:x.description||'',description:x.description||'',media:media(x),location:[x.localisation?.quartier,x.localisation?.ville,x.utilisateur?.localisation?.ville,x.zoneCouverture?.join(', '),x.zones?.join(', ')].filter(Boolean).join(', '),rating:x.noteMoyenne||0,reviewCount:x.nombreEvaluations||x.nombreAvis||0,action:{label:'Voir'},href:appPath(href),children:favoriteType?<FavoriteButton type={favoriteType} targetId={String(x._id)}/>:undefined};
  if(type==='restaurant')return <RestaurantCard {...common} cuisine={x.cuisine||x.categorie||'Restaurant'}/>;
  if(type==='hotel')return <HotelCard {...common} category="Hébergement"/>;
  if(type==='livreur')return <CourierCard {...common} transport={x.moyenTransport||'Livraison'} available={x.disponibilite==='en_ligne'}/>;
  if(type==='annonce')return <AnnonceCard {...common} category={x.categorie||'Annonce'}/>;
  if(type==='produit'||type==='plat')return <ProductCard {...common} price={x.prix!=null?`${Number(x.prix).toLocaleString('fr-FR')} FCFA`:undefined}/>;
  return <BusinessCard {...common} category={type==='agence'?'Agence de livraison':'Boutique'}/>;
 })}</section>}</main>;
}
