import { useEffect, useState } from 'react';
import { ArrowRight, Bell, CheckCheck, RefreshCw } from 'lucide-react';

const icons: Record<string, string> = {
  nouveau_message: 'Nouveau message', piece_jointe: 'Pièce jointe', nouvelle_commande: 'Nouvelle commande',
  statut_commande: 'Mise à jour de commande', offre: 'Nouvelle offre', offre_refusee: 'Offre refusée',
  offre_livraison: 'Offre de livraison', offre_livraison_contre_proposition: 'Contre-proposition de livraison',
  offre_livraison_refusee: 'Offre de livraison refusée', offre_livraison_acceptee: 'Offre de livraison acceptée',
  paiement_echoue: 'Paiement échoué', nouvelle_reservation: 'Nouvelle réservation', statut_reservation: 'Mise à jour de réservation',
  demande_livraison_acceptee: 'Livraison acceptée', nouvelle_livraison: 'Nouvelle livraison', statut_livraison: 'Mise à jour de livraison',
  nouvel_avis: 'Nouvel avis', paiement_confirme: 'Paiement confirmé', demande_evaluation: 'Évaluation demandée',
  nouvelle_evaluation_livreur: 'Nouvelle évaluation livreur', compte_suspendu: 'Compte suspendu', compte_reactive: 'Compte réactivé',
  litige_traite: 'Litige traité', payout_verse: 'Versement effectué', mission_groupee_proposee: 'Mission groupée proposée',
  mission_groupee_agence: 'Mission groupée proposée à l’agence', statut_livraison_groupee: 'Mise à jour de livraison',
  paiement_especes_confirme: 'Paiement en espèces confirmé', nouvelle_mission_livraison: 'Nouvelle mission de livraison',
  nouvelle_commande_especes: 'Nouvelle commande — paiement à la livraison', commande_confirmee: 'Commande confirmée',
  paiement_livraison: 'Paiement de livraison confirmé', paiement_livraison_echoue: 'Paiement de livraison échoué',
  invitation_agence: 'Invitation d’agence', affectation_livraison: 'Mission proposée par votre agence',
  mission_agence_reponse: 'Réponse de l’agence', reservation_confirmee: 'Réservation confirmée', reservation_payee: 'Réservation payée'
};
import { API_BASE } from '../services/apiConfig';
import { appPath } from '../utils/navigation';
async function api(path:string,token:string,method='GET'){const r=await fetch(API_BASE+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'}});const b=await r.json().catch(()=>({}));if(!r.ok)throw new Error(b.message||'Action impossible.');return b;}
export function NotificationsPage(){const token=localStorage.getItem('token')||'';const [items,setItems]=useState<any[]>([]);const [unreadTotal,setUnreadTotal]=useState(0);const [loading,setLoading]=useState(true);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 async function refresh(){try{setError('');const [list,count]=await Promise.all([api('/api/notifications?limite=50',token),api('/api/notifications/non-lues',token)]);setItems(list);setUnreadTotal(Number(count.total||0));}catch(e){setError(e instanceof Error?e.message:'Impossible de charger les notifications.');}finally{setLoading(false);}}
 useEffect(()=>{if(!token){window.location.replace(appPath('/connexion')+'?returnTo='+encodeURIComponent('/notifications'));return;}refresh();},[token]);
 async function markAll(){setBusy(true);try{await api('/api/notifications/lues',token,'PUT');setItems(old=>old.map(x=>({...x,lu:true})));setUnreadTotal(0);}catch(e){setError(e instanceof Error?e.message:'Impossible de mettre à jour les notifications.');}finally{setBusy(false);}}
 async function open(item:any){if(!item.lu){try{await api(`/api/notifications/${item._id}/lue`,token,'PUT');setItems(old=>old.map(x=>x._id===item._id?{...x,lu:true}:x));if(!item.lu)setUnreadTotal(value=>Math.max(0,value-1));}catch(e){setError(e instanceof Error?e.message:'Impossible de mettre à jour cette notification.');return;}}const href=typeof item.lien==='string'&&item.lien.startsWith('/')?item.lien:'/app';window.location.href=appPath(href);}
 const unread=unreadTotal;
 return <main className="notifications-page"><header className="notifications-heading"><span className="section-eyebrow">Votre espace personnel</span><h2>Vos notifications</h2><p>Retrouvez les événements qui demandent votre attention et ouvrez directement l’activité concernée.</p></header>{error&&<div className="commerce-inline-state error" role="alert">{error}</div>}{loading?<div className="personal-center-state"><RefreshCw size={20}/> Chargement…</div>:<><div className="notifications-toolbar"><span>{unread} notification{unread>1?'s':''} non lue{unread>1?'s':''}</span><button className="button button-secondary" disabled={!unread||busy} onClick={markAll}><CheckCheck size={16}/>{busy?'Mise à jour…':'Tout marquer comme lu'}</button></div>{items.length===0?<div className="personal-center-empty"><Bell size={25}/><strong>Vous êtes à jour.</strong><p>Vos notifications apparaîtront ici lorsqu’un événement concernera votre activité.</p></div>:<div className="notifications-list">{items.map(item=><button type="button" key={item._id} className={`notification-item ${item.lu?'is-read':'is-unread'}`} onClick={()=>open(item)}><span className="notification-dot"/><span className="notification-copy"><strong>{item.titre||icons[item.type]||'Notification Loka'}</strong><span>{item.message}</span><small>{new Date(item.createdAt).toLocaleString('fr-FR')}</small></span><ArrowRight size={17}/></button>)}</div>}</>}</main>;
}
