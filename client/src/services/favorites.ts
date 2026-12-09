import { API_BASE, httpErrorMessage } from './apiConfig';
export type FavoriteType = 'annonce' | 'produit' | 'boutique' | 'restaurant' | 'hotel' | 'livreur' | 'agence';
export type FavoriteItem = { id:string; type:FavoriteType; cibleId:string; titre:string; description:string; image:string; href:string; lieu?:string; indisponible:boolean; prix?:number|null; createdAt:string };
export type GuestFavorite = { type:FavoriteType; cibleId:string; savedAt:string };
const GUEST_KEY='loka_guest_favorites_v1';
const typeLabels:Record<FavoriteType,string>={annonce:'Annonce',produit:'Produit',boutique:'Boutique',restaurant:'Restaurant',hotel:'Hôtel',livreur:'Livreur',agence:'Agence de livraison'};
const hrefFor=(type:FavoriteType,id:string)=>({annonce:`/annonce/${id}`,produit:`/produit/${id}`,boutique:`/boutique/${id}`,restaurant:`/restaurant/${id}`,hotel:`/hotel/${id}`,livreur:`/livreur/${id}`,agence:`/agence/${id}`}[type]);
async function request<T>(path:string, token:string, options:RequestInit={}) {
  const response=await fetch(`${API_BASE}${path}`,{...options,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...(options.headers||{})}});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(httpErrorMessage(response.status,data,'Impossible de communiquer avec Loka.'));
  return data as T;
}
export function getGuestFavorites():GuestFavorite[]{
  try { const raw=JSON.parse(localStorage.getItem(GUEST_KEY)||'[]'); if(!Array.isArray(raw))return []; const seen=new Set<string>(); return raw.filter((x:any)=>x&&['annonce','produit','boutique','restaurant','hotel','livreur','agence'].includes(x.type)&&typeof x.cibleId==='string'&&x.cibleId.length>0).filter((x:any)=>{const k=`${x.type}:${x.cibleId}`;if(seen.has(k))return false;seen.add(k);return true;}).slice(0,100); } catch { return []; }
}
export function setGuestFavorite(type:FavoriteType,cibleId:string,favori:boolean){
  const current=getGuestFavorites(); const key=`${type}:${cibleId}`; const next=favori?[...current.filter(x=>`${x.type}:${x.cibleId}`!==key),{type,cibleId,savedAt:new Date().toISOString()}]:current.filter(x=>`${x.type}:${x.cibleId}`!==key);
  localStorage.setItem(GUEST_KEY,JSON.stringify(next.slice(-100))); return favori;
}
export function removeGuestFavorite(type:FavoriteType,cibleId:string){setGuestFavorite(type,cibleId,false);}
export async function resolveGuestFavorites():Promise<FavoriteItem[]>{
  const items=getGuestFavorites();
  return Promise.all(items.map(async item=>{
    const fallback:FavoriteItem={id:`guest:${item.type}:${item.cibleId}`,type:item.type,cibleId:item.cibleId,titre:typeLabels[item.type],description:'Enregistré sur cet appareil. Connectez-vous pour synchroniser cette découverte.',image:'',href:hrefFor(item.type,item.cibleId),indisponible:false,createdAt:item.savedAt};
    try {
      const response=await fetch(`${API_BASE}/api/favoris/public/${item.type}/${encodeURIComponent(item.cibleId)}`);
      if(!response.ok) return {...fallback,indisponible:true,description:'Ce contenu n’est plus accessible.'};
      const entity=await response.json();
      return {...fallback,titre:entity.titre||fallback.titre,description:entity.description||fallback.description,image:entity.image||'',lieu:entity.lieu,prix:entity.prix??null,indisponible:Boolean(entity.indisponible)};
    } catch { return fallback; }
  }));
}
export async function mergeGuestFavorites(token:string){
  const items=getGuestFavorites(); if(!items.length)return {fusionnes:0,ignores:0};
  const result=await request<{fusionnes:number;ignores:number}>('/api/favoris/fusion',token,{method:'POST',body:JSON.stringify({favoris:items.map(({type,cibleId})=>({type,cibleId}))})});
  localStorage.removeItem(GUEST_KEY); cache=null; cachePromise=null; return result;
}
let cacheToken=''; let cache:Set<string>|null=null; let cachePromise:Promise<Set<string>>|null=null;
const key=(type:FavoriteType,id:string)=>`${type}:${id}`;
function resetForToken(token:string){if(cacheToken!==token){cacheToken=token;cache=null;cachePromise=null;}}
export async function getFavorites(token:string){resetForToken(token);const items=await request<FavoriteItem[]>('/api/favoris',token);cache=new Set(items.map(item=>key(item.type,item.cibleId)));cachePromise=Promise.resolve(cache);return items;}
export async function getFavoriteStatus(token:string,type:FavoriteType,id:string){resetForToken(token);if(cache)return {favori:cache.has(key(type,id))};if(!cachePromise){cachePromise=request<FavoriteItem[]>('/api/favoris',token).then(items=>{cache=new Set(items.map(item=>key(item.type,item.cibleId)));return cache;}).catch(()=>{cachePromise=null;throw new Error('Chargement des favoris indisponible.');});}try{return {favori:(await cachePromise).has(key(type,id))};}catch{return request<{favori:boolean}>(`/api/favoris/${type}/${encodeURIComponent(id)}`,token);}}
export async function setFavorite(token:string,type:FavoriteType,id:string,favori:boolean){resetForToken(token);const result=await request<{favori:boolean}>(`/api/favoris/${type}/${encodeURIComponent(id)}`,token,{method:'PUT',body:JSON.stringify({favori})});if(cache){const itemKey=key(type,id);if(result.favori)cache.add(itemKey);else cache.delete(itemKey);}return result;}
