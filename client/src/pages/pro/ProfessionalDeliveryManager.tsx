import { appPath, navigate } from '../../utils/navigation';
import { API_BASE } from '../../services/apiConfig';
import { useEffect, useState } from 'react';
import { Bike, Check, Clock3, MapPin, RefreshCw, Truck, WalletCards, UserPlus, Power, Save } from 'lucide-react';
import { Button } from '../../components/primitives/Button';
import {
  getMyDeliveries,
  getMyDeliveryRequests,
  acceptDelivery,
  getAgencyInvitations,
  respondAgencyInvitation,
  acceptDeliveryAssignment,
  declineDeliveryAssignment,
  getMyCourierProfile,
  updateMyCourierProfile,
  getGroupMissions, acceptGroupMission, declineGroupMission, validateGroupStop,
} from '../../services/delivery';

const money=(n:number)=>`${Number(n||0).toLocaleString('fr-FR')} FCFA`;

export function ProfessionalDeliveryManager(){
  const token=localStorage.getItem('token');
  const [tab,setTab]=useState<'courier'|'business'>(()=>['vente','restauration'].includes(new URLSearchParams(window.location.search).get('espaceType')||'')?'business':'courier');
  const [available,setAvailable]=useState<any[]>([]);
  const [mine,setMine]=useState<any[]>([]);
  const [business,setBusiness]=useState<any[]>([]);
  const [groupMissions,setGroupMissions]=useState<any[]>([]);
  const [groupCodes,setGroupCodes]=useState<Record<string,string>>({});const [groupCashAmounts,setGroupCashAmounts]=useState<Record<string,string>>({});const [groupCashConfirmed,setGroupCashConfirmed]=useState<Record<string,boolean>>({});
  const [groupBusy,setGroupBusy]=useState('');
  const [invitations,setInvitations]=useState<any[]>([]);
  const [profile,setProfile]=useState<any>(null);
  const [zonesDraft,setZonesDraft]=useState('');
  const [tarifBaseDraft,setTarifBaseDraft]=useState('');
  const [supplementDraft,setSupplementDraft]=useState('');
  const [distanceDraft,setDistanceDraft]=useState('0');
  const [transportDraft,setTransportDraft]=useState('moto');
  const [loading,setLoading]=useState(true);
  const [savingProfile,setSavingProfile]=useState(false);
  const [error,setError]=useState('');
  const [profileMessage,setProfileMessage]=useState('');

  async function fetchAvailable(authToken:string){
    const r=await fetch(`${API_BASE}/api/demandes-livraison/disponibles`,{headers:{Authorization:`Bearer ${authToken}`}});
    const b=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(b.message||'Impossible de charger les demandes.');
    return b;
  }

  function hydrateProfile(p:any){
    setProfile(p);
    setZonesDraft((p.zoneCouverture||[]).join(', '));
    setTarifBaseDraft(p.tarifBase==null?'':String(p.tarifBase));
    setSupplementDraft(p.supplementKm==null?'':String(p.supplementKm));
    setDistanceDraft(String(p.distanceIncluseKm??0));
    setTransportDraft(p.moyenTransport||'moto');
  }

  async function load(){
    if(!token){setError('Connectez-vous pour accéder à votre espace livraison.');setLoading(false);return;}
    setError('');
    try{
      const [m,b,i,g]=await Promise.all([
        getMyDeliveries(token),
        getMyDeliveryRequests(token),
        getAgencyInvitations(token).catch(()=>[]),
        getGroupMissions(token).catch(()=>[]),
      ]);
      setMine(m);setBusiness(b);setInvitations(i);setGroupMissions(g.filter((x:any)=>Boolean(x.livreur))); 
      try{
        const p=await getMyCourierProfile(token);
        hydrateProfile(p);
        if(p.statut==='active'&&p.disponibilite==='en_ligne'&&!p.missionActive){
          try{setAvailable(await fetchAvailable(token));}catch(e){setAvailable([]);setProfileMessage(e instanceof Error?e.message:'Demandes indisponibles.');}
        }else setAvailable([]);
      }catch(e){setProfile(null);setAvailable([]);}
    }catch(e){setError(e instanceof Error?e.message:'Impossible de charger les livraisons.');}
    finally{setLoading(false);}
  }
  useEffect(()=>{load()},[]);

  async function saveProfile(){
    if(!token||!profile)return;
    setSavingProfile(true);setProfileMessage('');setError('');
    const optionalNumber=(value:string)=>value.trim()===''?null:Number(value);
    try{
      const updated=await updateMyCourierProfile({
        zoneCouverture:zonesDraft.split(',').map(x=>x.trim()).filter(Boolean),
        moyenTransport:transportDraft,
        tarifBase:optionalNumber(tarifBaseDraft),
        supplementKm:optionalNumber(supplementDraft),
        distanceIncluseKm:distanceDraft.trim()===''?0:Number(distanceDraft),
      },token);
      hydrateProfile(updated);
      setProfileMessage('Profil et paramètres tarifaires enregistrés.');
      await load();
    }catch(e){setError(e instanceof Error?e.message:'Impossible d’enregistrer le profil.');}
    finally{setSavingProfile(false);}
  }

  async function toggleAvailability(){
    if(!token||!profile)return;
    setSavingProfile(true);setError('');setProfileMessage('');
    try{
      const updated=await updateMyCourierProfile({disponibilite:profile.disponibilite==='en_ligne'?'hors_ligne':'en_ligne'},token);
      hydrateProfile(updated);await load();
    }catch(e){setError(e instanceof Error?e.message:'Impossible de modifier la disponibilité.');}
    finally{setSavingProfile(false);}
  }

  async function answerAssignment(id:string,decision:'accept'|'decline'){
    if(!token)return;
    try{
      if(decision==='accept')await acceptDeliveryAssignment(id,token);
      else await declineDeliveryAssignment(id,token);
      await load();
    }catch(e){setError(e instanceof Error?e.message:'Impossible de traiter cette affectation.');}
  }
  async function answerGroup(id:string,decision:'accept'|'decline'){
    if(!token)return;setGroupBusy(id);setError('');
    try{if(decision==='accept')await acceptGroupMission(id,token);else await declineGroupMission(id,token);await load();}
    catch(e){setError(e instanceof Error?e.message:'Impossible de répondre à la mission groupée.');}finally{setGroupBusy('');}
  }
  async function validateGroup(mission:any,stop:any){
    if(!token)return;const code=groupCodes[stop._id]||'';if(!code.trim()){setError('Saisissez le code de cet arrêt.');return;}setGroupBusy(String(stop._id));setError('');
    try{const demande=stop.demandeLivraison;const confirmation=stop.type==='dropoff'&&demande?.modePaiementCommande==='especes'?{confirmerPaiementEspeces:groupCashConfirmed[stop._id]===true,montantEncaisse:Number(groupCashAmounts[stop._id])}:undefined;await validateGroupStop(mission._id,stop._id,code,token,confirmation);setGroupCodes(old=>({...old,[stop._id]:''}));setGroupCashAmounts(old=>({...old,[stop._id]:''}));setGroupCashConfirmed(old=>({...old,[stop._id]:false}));await load();}
    catch(e){setError(e instanceof Error?e.message:'Impossible de valider cet arrêt.');}finally{setGroupBusy('');}
  }
  async function answerInvitation(agenceId:string,decision:'acceptee'|'refusee'){
    if(!token)return;
    try{await respondAgencyInvitation(agenceId,decision,token);await load();}
    catch(e){setError(e instanceof Error?e.message:'Impossible de répondre à l’invitation.');}
  }
  async function take(id:string){
    if(!token)return;
    try{await acceptDelivery(id,token);await load();navigate(appPath(`/livraison/${id}`));}
    catch(e){setError(e instanceof Error?e.message:'Cette demande n’est plus disponible.');}
  }

  if(loading)return <main className="hotel-dashboard-page"><div className="hotel-dashboard-loading"><RefreshCw size={20}/> Chargement…</div></main>;
  return <main className="hotel-dashboard-page">
    <header className="hotel-dashboard-header"><div><span className="section-eyebrow">Espace professionnel · Livraison</span><h1>Gestion des livraisons</h1><p>Demandes, missions et historique utilisent les états du backend.</p></div><Button variant="secondary" onClick={load}><RefreshCw size={15}/> Actualiser</Button></header>
    <nav className="hotel-dashboard-tabs"><button className={tab==='courier'?'active':''} onClick={()=>setTab('courier')}><Bike size={14}/> Livreur</button><button className={tab==='business'?'active':''} onClick={()=>setTab('business')}><Truck size={14}/> Activité professionnelle</button></nav>
    {error&&<div className="hotel-dashboard-error">{error}</div>}
    {tab==='courier'?<>
      {profile?<section className="pro-delivery-panel">
        <div className="pro-delivery-toolbar"><div><span className="section-eyebrow">Mon profil livreur</span><h3>Disponibilité et tarification</h3></div><Button variant={profile.disponibilite==='en_ligne'?'secondary':'primary'} onClick={toggleAvailability} disabled={savingProfile}><Power size={15}/>{profile.disponibilite==='en_ligne'?'Passer hors ligne':'Passer en ligne'}</Button></div>
        <div className="pro-delivery-profile-grid">
          <label>Zones desservies (séparées par des virgules)<input className="input" value={zonesDraft} onChange={e=>setZonesDraft(e.target.value)} placeholder="Cotonou, Abomey-Calavi"/></label>
          <label>Moyen de transport<select className="input" value={transportDraft} onChange={e=>setTransportDraft(e.target.value)}><option value="moto">Moto</option><option value="vélo">Vélo</option><option value="voiture">Voiture</option><option value="à pied">À pied</option></select></label>
          <label>Tarif de base (FCFA)<input className="input" type="number" min="0" value={tarifBaseDraft} onChange={e=>setTarifBaseDraft(e.target.value)} placeholder="À définir"/></label>
          <label>Supplément par km (FCFA)<input className="input" type="number" min="0" value={supplementDraft} onChange={e=>setSupplementDraft(e.target.value)} placeholder="À définir"/></label>
          <label>Distance incluse (km)<input className="input" type="number" min="0" value={distanceDraft} onChange={e=>setDistanceDraft(e.target.value)}/></label>
        </div>
        <div className="pro-delivery-toolbar"><small>Sans tarif de base, supplément kilométrique ou GPS fiable, le client devra confirmer un prix convenu.</small><Button onClick={saveProfile} disabled={savingProfile}><Save size={15}/>{savingProfile?'Enregistrement…':'Enregistrer le profil'}</Button></div>
        {profileMessage&&<div className="commerce-inline-state success">{profileMessage}</div>}
      </section>:<section className="pro-delivery-panel"><span className="section-eyebrow">Profil non configuré</span><h3>Créez votre profil livreur</h3><p>Votre profil livreur est nécessaire pour recevoir des missions, définir vos zones et gérer votre disponibilité.</p><a className="button button-primary" href={appPath('/app')}>Configurer mon espace livreur</a></section>}
      {invitations.length>0&&<section className="pro-delivery-panel"><span className="section-eyebrow">Réseau professionnel</span><h3>Invitations d’agences</h3>{invitations.map(inv=><article className="history-row" key={inv.agenceId}><div><strong>{inv.nom}</strong><small>Zones : {(inv.zones||[]).join(', ')||'Non précisées'}</small></div><div><Button variant="secondary" onClick={()=>answerInvitation(inv.agenceId,'refusee')}>Refuser</Button><Button onClick={()=>answerInvitation(inv.agenceId,'acceptee')}>Accepter</Button></div></article>)}</section>}
      <section className="pro-delivery-kpis"><div><Truck size={18}/><strong>{available.length}</strong><span>missions disponibles</span></div><div><Check size={18}/><strong>{mine.filter(x=>x.statut==='livrée').length}</strong><span>livrées</span></div><div><WalletCards size={18}/><strong>{money(mine.reduce((s,x)=>s+Number(x.montantLivreur||0),0))}</strong><span>rémunération cumulée</span></div><div><Clock3 size={18}/><strong>{mine.filter(x=>!['livrée','annulée'].includes(x.statut)).length}</strong><span>en cours</span></div></section>
      {groupMissions.length>0&&<section className="pro-delivery-panel"><span className="section-eyebrow">Tournées multi-commandes</span><h3>Mes missions groupées</h3>{groupMissions.map(m=>{const stops=(m.stops||[]).slice().sort((a:any,b:any)=>a.ordre-b.ordre);const current=stops[m.arretCourant||0];return <article className="pro-delivery-mission-card" key={m._id}><div className="pro-delivery-mission-head"><div><span className="section-eyebrow">{m.statut}</span><h3>Mission {String(m._id).slice(-8).toUpperCase()}</h3><small>{stops.length} arrêts · {m.arretCourant||0}/{stops.length} validés</small></div></div><div className="pro-route-block">{stops.map((stop:any)=><div key={stop._id}><MapPin size={14}/><span><small>{stop.type==='pickup'?'Retrait':'Remise'} · étape {stop.ordre} {stop.valideeLe?'· validée':''}</small><strong>{stop.adresse?.ville}, {stop.adresse?.quartier} — {stop.adresse?.details}</strong><small>Commande {String(stop.commande?.id||'').slice(-8).toUpperCase()} {stop.type==='dropoff'?`· Frais alloués : ${Number(stop.montantAlloue||0).toLocaleString('fr-FR')} FCFA`:''}</small></span></div>)}</div>{m.statut==='assignée'&&!m.affectationAccepteeLe&&<div className="validation-actions"><Button disabled={groupBusy===m._id} onClick={()=>answerGroup(m._id,'accept')}>Accepter la tournée</Button><Button variant="secondary" disabled={groupBusy===m._id} onClick={()=>answerGroup(m._id,'decline')}>Refuser</Button></div>}{m.statut==='en_route'&&current&&<div className="validation-actions"><label>{current.type==='pickup'?'Code de récupération':'Code de remise'}<input className="input" value={groupCodes[current._id]||''} onChange={e=>setGroupCodes(old=>({...old,[current._id]:e.target.value}))} placeholder="Code communiqué au point d’arrêt"/></label>{current.type==='dropoff'&&current.demandeLivraison?.modePaiementCommande==='especes'&&<><strong>À encaisser : {Number(current.demandeLivraison.montantAEncaisser||0).toLocaleString('fr-FR')} FCFA</strong><input className="input" type="number" min="0" value={groupCashAmounts[current._id]||''} onChange={e=>setGroupCashAmounts(old=>({...old,[current._id]:e.target.value}))} placeholder="Montant réellement reçu"/><label><input type="checkbox" checked={groupCashConfirmed[current._id]===true} onChange={e=>setGroupCashConfirmed(old=>({...old,[current._id]:e.target.checked}))}/> Je confirme avoir reçu les espèces.</label></>}<Button disabled={groupBusy===current._id||!(groupCodes[current._id]||'').trim()||(current.type==='dropoff'&&current.demandeLivraison?.modePaiementCommande==='especes'&&(!groupCashConfirmed[current._id]||groupCashAmounts[current._id]==null||groupCashAmounts[current._id]===''))} onClick={()=>validateGroup(m,current)}>{current.type==='pickup'?'Valider le retrait':current.demandeLivraison?.modePaiementCommande==='especes'?'Confirmer la remise et le paiement':'Valider la remise'}</Button></div>}{m.statut==='terminée'&&<div className="commerce-inline-state success">Tous les retraits et toutes les remises sont confirmés.</div>}</article>})}</section>}
      <section className="pro-delivery-panel"><div className="pro-delivery-toolbar"><div><span className="section-eyebrow">Marché des demandes</span><h3>Livraisons disponibles</h3></div></div>{available.length===0?<div className="hotel-empty-state">Aucune demande disponible dans vos zones pour le moment.</div>:available.map(m=><article className="pro-delivery-mission-card" key={m._id}><div className="pro-delivery-mission-head"><div><span className="section-eyebrow">{m.sourceType}</span><h3>{String(m._id).slice(-10).toUpperCase()}</h3><small>{m.adresseLivraison?.ville} · {m.adresseLivraison?.quartier}</small></div><strong>{money(m.montantLivreur||m.tarif)}</strong></div><div className="pro-route-block"><div><MapPin size={14}/><span><small>Retrait</small><strong>{m.adresseRecuperation?.details||'Adresse du vendeur'}</strong></span></div><div><MapPin size={14}/><span><small>Destination</small><strong>{m.adresseLivraison?.details||'Destination'}</strong></span></div></div><Button onClick={()=>take(m._id)}>Accepter la mission</Button></article>)}</section>
      <section className="pro-delivery-panel"><span className="section-eyebrow">Mes missions</span><h3>Historique et missions en cours</h3>{mine.map(m=><article className="history-row" key={m._id}><div><strong>{String(m._id).slice(-10).toUpperCase()}</strong><small>{m.adresseLivraison?.ville}, {m.adresseLivraison?.quartier}</small></div><div><span className="badge badge-info">{m.statut}</span><strong>{money(m.montantLivreur)}</strong></div>{m.statut==='assignée'&&!m.affectationAccepteeLe?<div><Button onClick={()=>answerAssignment(m._id,'accept')}>Accepter</Button><Button variant="secondary" onClick={()=>answerAssignment(m._id,'decline')}>Refuser</Button></div>:<a className="button button-secondary" href={`/livraison/${m._id}`}>Ouvrir</a>}</article>)}</section>
    </>:<section className="pro-delivery-panel"><span className="section-eyebrow">Demandes liées à mon activité</span><h3>Livraisons créées</h3>{business.length===0?<div className="hotel-empty-state">Aucune demande de livraison.</div>:business.map(m=><article className="history-row" key={m._id}><div><strong>{String(m._id).slice(-10).toUpperCase()}</strong><small>{m.sourceType} · {m.adresseLivraison?.ville}, {m.adresseLivraison?.quartier}</small></div><div><span className="badge badge-info">{m.statut}</span><strong>{m.tarifStatut==='confirme'?money(m.tarif):'Tarif à confirmer'}</strong></div><a className="button button-secondary" href={`/livraison/${m._id}`}>Suivre</a></article>)}</section>}
  </main>;
}
