import { useEffect, useState } from 'react';
import { Heart } from 'lucide-react';
import { appPath } from '../utils/navigation';
import { getFavoriteStatus, setFavorite, setGuestFavorite, type FavoriteType } from '../services/favorites';

type Props={type:FavoriteType;targetId:string;className?:string;label?:boolean;onChange?:(saved:boolean)=>void};
export function FavoriteButton({type,targetId,className='',label=false,onChange}:Props){
  const token=localStorage.getItem('token')||'';
  const [saved,setSaved]=useState(false);const [loading,setLoading]=useState(false);const [ready,setReady]=useState(false);const [error,setError]=useState('');
  useEffect(()=>{let alive=true;setReady(false);if(!targetId){setSaved(false);setReady(true);return;}if(!token){try{const raw=JSON.parse(localStorage.getItem('loka_guest_favorites_v1')||'[]');setSaved(Array.isArray(raw)&&raw.some((x:any)=>x.type===type&&x.cibleId===targetId));}catch{setSaved(false);}setReady(true);return;}getFavoriteStatus(token,type,targetId).then(x=>{if(alive)setSaved(x.favori);}).catch(()=>undefined).finally(()=>{if(alive)setReady(true);});return()=>{alive=false;};},[token,type,targetId]);
  async function toggle(){if(loading||!targetId)return;setLoading(true);setError('');try{if(!token){const next=setGuestFavorite(type,targetId,!saved);setSaved(next);onChange?.(next);return;}const result=await setFavorite(token,type,targetId,!saved);setSaved(result.favori);onChange?.(result.favori);}catch(e){setError(e instanceof Error?e.message:'Impossible de modifier vos favoris.');}finally{setLoading(false);}}
  return <span className="loka-favorite-wrap"><button type="button" className={`loka-favorite-button ${saved?'is-saved':''} ${className}`} onClick={toggle} disabled={loading||!ready} aria-pressed={saved} aria-label={saved?'Retirer des favoris':token?'Ajouter aux favoris':'Enregistrer sur cet appareil'} title={saved?'Retirer des favoris':token?'Ajouter aux favoris':'Enregistrer sur cet appareil'}><Heart size={18} fill={saved?'currentColor':'none'}/>{label&&<span>{saved?'Enregistré':'Ajouter aux favoris'}</span>}</button>{error&&<span className="loka-favorite-error" role="alert">{error}</span>}</span>;
}
