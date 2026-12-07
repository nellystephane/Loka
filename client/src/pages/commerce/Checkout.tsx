import React from 'react';
import { ArrowLeft, CreditCard, MapPin, ShieldCheck, Smartphone, Truck, LocateFixed, RefreshCw } from 'lucide-react';
import { CartItem, getPaymentStatus, initiatePayment, readCart, writeCart, clearCart, AdresseLivraison, getDeliveryOptions, createDeliveryQuote, DeliveryProviderOption, DeliveryQuote } from '../../services/commerce';
import { appPath } from '../../utils/navigation';
import { API_BASE } from '../../services/apiConfig';

const money = (n: number) => `${new Intl.NumberFormat('fr-FR').format(n)} FCFA`;
type DeliveryGroup={key:string;sourceType:'vente'|'restauration';sourceId:string;name:string};
const groupKey=(type:'vente'|'restauration',id:string)=>`${type}:${id}`;
const getGroupItems=(items:CartItem[],group:DeliveryGroup)=>items.filter(item=>group.sourceType==='vente'?item.boutiqueId===group.sourceId:item.restaurantId===group.sourceId);
const groupItemsAreFree=(items:CartItem[],group:DeliveryGroup)=>{const selected=getGroupItems(items,group);return selected.length>0&&selected.every(item=>item.livraisonGratuite===true);};
const groupHasMixedShipping=(items:CartItem[],group:DeliveryGroup)=>{const selected=getGroupItems(items,group);return selected.some(item=>item.livraisonGratuite===true)&&selected.some(item=>item.livraisonGratuite!==true);};

function collectDeliveryGroups(items:CartItem[]):DeliveryGroup[]{
  const groups=new Map<string,DeliveryGroup>();
  for(const item of items){
    if(item.type==='boutique'&&item.boutiqueId)groups.set(groupKey('vente',item.boutiqueId),{key:groupKey('vente',item.boutiqueId),sourceType:'vente',sourceId:item.boutiqueId,name:item.seller||'Boutique'});
    if(item.type==='restaurant'&&item.restaurantId)groups.set(groupKey('restauration',item.restaurantId),{key:groupKey('restauration',item.restaurantId),sourceType:'restauration',sourceId:item.restaurantId,name:item.seller||'Restaurant'});
  }
  return [...groups.values()];
}

function buildContext(items: CartItem[], address: AdresseLivraison | null, quotes:Record<string,DeliveryQuote>, modePaiementCommande:'loka'|'especes') {
  const boutiques = new Map<string, CartItem[]>();
  const restaurants = new Map<string, CartItem[]>();
  for (const item of items) {
    if (item.type === 'boutique' && item.boutiqueId && item.produitId) { const list = boutiques.get(item.boutiqueId) || []; list.push(item); boutiques.set(item.boutiqueId, list); }
    if (item.type === 'restaurant' && item.restaurantId && item.platId) { const list = restaurants.get(item.restaurantId) || []; list.push(item); restaurants.set(item.restaurantId, list); }
  }
  const groups: any[] = [];
  boutiques.forEach((group, boutiqueId) => {
    const quote=quotes[groupKey('vente',boutiqueId)];
    groups.push({type:'boutique',boutiqueId,articles:group.map(item=>({produitId:item.produitId,quantite:item.quantity,varianteChoisie:item.variant||''})),livraisonDemandee:!!address,adresseLivraison:address||{},devisLivraisonId:quote?.devisId,priseEnChargeLivraison:'client'});
  });
  restaurants.forEach((group, restaurantId) => {
    const quote=quotes[groupKey('restauration',restaurantId)];
    groups.push({type:'restaurant',restaurantId,articles:group.map(item=>({platId:item.platId,quantite:item.quantity})),modeService:address?'livraison':'a_emporter',adresseLivraison:address||{},devisLivraisonId:quote?.devisId,priseEnChargeLivraison:'client'});
  });
  if (groups.length === 0) throw new Error('Le panier ne contient aucun article raccordé à un espace Loka réel.');
  return { type: groups.length === 1 ? (groups[0].type === 'boutique' ? 'panier_boutique' : 'panier_restaurant') : 'panier_multi', panier: groups.length === 1 ? groups[0] : { groupes: groups }, modePaiementCommande };
}

export function Checkout() {
  const [items, setItems] = React.useState<CartItem[]>(readCart);
  const [delivery, setDelivery] = React.useState(false);
  const [modePaiementCommande,setModePaiementCommande]=React.useState<'loka'|'especes'>('loka');
  const [cashConfirmation,setCashConfirmation]=React.useState(false);
  const [createdOrders,setCreatedOrders]=React.useState<Array<{id:string;reference:string;type:string;nomEspace:string}>>([]);
  const [metadataReady,setMetadataReady]=React.useState(false);
  const [metadataError,setMetadataError]=React.useState('');
  const [address, setAddress] = React.useState<AdresseLivraison>({ details: '', ville: '', quartier: '' });
  const [options,setOptions]=React.useState<Record<string,DeliveryProviderOption[]>>({});
  const [selectedProviders,setSelectedProviders]=React.useState<Record<string,string>>({});
  const [quotes,setQuotes]=React.useState<Record<string,DeliveryQuote>>({});
  const [optionErrors,setOptionErrors]=React.useState<Record<string,string>>({});
  const [loadingOptions,setLoadingOptions]=React.useState(false);
  const [quoteBusy,setQuoteBusy]=React.useState('');
  const [status, setStatus] = React.useState<'idle' | 'opening' | 'pending' | 'success' | 'error'>('idle');
  const [message, setMessage] = React.useState('');
  const [locationMessage, setLocationMessage] = React.useState('');
  const [transactionId, setTransactionId] = React.useState<string | null>(null);

  React.useEffect(() => setItems(readCart()), []);
  const cartSignature=items.map(item=>`${item.type}:${item.produitId||item.platId||item.id}:${item.quantity}`).join('|');
  React.useEffect(()=>{
    if(!items.length){setMetadataReady(true);setMetadataError('');return;}
    let cancelled=false;setMetadataReady(false);setMetadataError('');
    Promise.all(items.map(async item=>{
      const id=item.type==='boutique'?item.produitId:item.platId;
      if(!id)return {...item,metadataVerified:false,livraisonPossible:false,livraisonGratuite:false,paiementALaLivraisonPossible:false};
      try{
        const endpoint=item.type==='boutique'?`/api/produits/${id}/checkout`:`/api/plats/${id}/checkout`;
        const response=await fetch(`${API_BASE}${endpoint}`);const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.message||'Article indisponible.');
        return {...item,name:data.nom||item.name,unitPrice:Number(data.prix??item.unitPrice),livraisonPossible:data.livraisonPossible!==false,livraisonGratuite:!!data.livraisonGratuite,paiementALaLivraisonPossible:!!data.paiementALaLivraisonPossible,metadataVerified:true};
      }catch(error){return {...item,metadataVerified:false,livraisonPossible:false,livraisonGratuite:false,paiementALaLivraisonPossible:false};}
    })).then(refreshed=>{if(cancelled)return;setItems(refreshed);writeCart(refreshed);const invalid=refreshed.filter(item=>!item.metadataVerified).length;setMetadataError(invalid?`${invalid} article(s) ne peuvent pas être vérifiés. Retournez au panier pour les retirer ou choisir un article disponible avant de poursuivre.`:'');setMetadataReady(true);}).catch(()=>{if(!cancelled){setMetadataError('Impossible de vérifier les articles du panier.');setMetadataReady(true);}});
    return ()=>{cancelled=true;};
  },[cartSignature]);
  const subtotal = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const deliveryGroups=React.useMemo(()=>collectDeliveryGroups(items),[items]);
  const deliveryTotal=deliveryGroups.reduce((sum,group)=>{const quote=quotes[group.key];if(!quote)return sum;return sum+(groupItemsAreFree(items,group)?0:Number(quote.montant||0));},0);
  const totalToPay=subtotal+(delivery?deliveryTotal:0);
  const itemsValid=metadataReady&&items.length>0&&items.every(item=>item.metadataVerified===true);
  const deliveryEligible=itemsValid&&items.every(item=>item.livraisonPossible!==false);
  const cashEligible=delivery&&deliveryEligible&&items.length>0&&items.every(item=>item.paiementALaLivraisonPossible===true);
  React.useEffect(()=>{if(!cashEligible&&modePaiementCommande==='especes')setModePaiementCommande('loka');},[cashEligible,modePaiementCommande]);
  const destinationReady=!!address.details?.trim()&&!!address.ville?.trim()&&typeof address.latitude==='number'&&Number.isFinite(address.latitude)&&typeof address.longitude==='number'&&Number.isFinite(address.longitude);

  React.useEffect(()=>{setQuotes({});},[address.ville,address.quartier,address.details,address.latitude,address.longitude]);
  React.useEffect(()=>{
    const token=window.localStorage.getItem('token');
    if(!delivery||!token||!destinationReady){setOptions({});setOptionErrors({});setLoadingOptions(false);return;}
    let stopped=false;setLoadingOptions(true);setOptions({});setOptionErrors({});
    const timer=window.setTimeout(()=>Promise.all(deliveryGroups.map(async group=>{
      try{const result=await getDeliveryOptions(token,group.sourceType,group.sourceId,address);return {key:group.key,options:result.options||[],error:''};}
      catch(e){return {key:group.key,options:[],error:e instanceof Error?e.message:'Prestataires indisponibles.'};}
    })).then(results=>{if(stopped)return;const next:Record<string,DeliveryProviderOption[]>={},errors:Record<string,string>={};for(const result of results){next[result.key]=result.options;if(result.error)errors[result.key]=result.error;}setOptions(next);setOptionErrors(errors);setSelectedProviders(old=>{const copy={...old};for(const result of results){const exists=result.options.some(o=>`${o.type}:${o.id}`===copy[result.key]);if(!exists&&result.options[0])copy[result.key]=`${result.options[0].type}:${result.options[0].id}`;}return copy;});}).finally(()=>{if(!stopped)setLoadingOptions(false);}),350);
    return ()=>{stopped=true;window.clearTimeout(timer);};
  },[delivery,destinationReady,address.ville,address.quartier,address.details,address.latitude,address.longitude,deliveryGroups]);

  React.useEffect(() => {
    if (!transactionId || status !== 'pending') return;
    const token = window.localStorage.getItem('token'); if (!token) return;
    let stopped = false; const startedAt = Date.now(); let timer: number | undefined;
    const poll = async () => {
      if (Date.now() - startedAt > 5 * 60 * 1000) { if (!stopped) { setStatus('error'); setMessage('La confirmation prend plus de temps que prévu. Vérifiez le statut dans vos commandes avant de réessayer, afin d’éviter un double paiement.'); } return; }
      try { const result = await getPaymentStatus(token, transactionId); if (stopped) return;
        if (result.transaction.statut === 'approuvé') { clearCart(); setCreatedOrders(result.commandes||[]); setStatus('success'); return; }
        if (['échoué', 'expiré'].includes(result.transaction.statut)) { setStatus('error'); setMessage('Le paiement n’a pas été confirmé. Aucun succès de commande n’est affiché.'); return; }
        timer = window.setTimeout(poll, 2500);
      } catch { if (!stopped) timer = window.setTimeout(poll, 4000); }
    };
    poll(); return () => { stopped = true; if (timer) window.clearTimeout(timer); };
  }, [transactionId, status]);

  async function getQuote(group:DeliveryGroup){
    const token=window.localStorage.getItem('token');if(!token)return;
    const selected=selectedProviders[group.key]||'';const [type,id]=selected.split(':');
    if(!type||!id){setMessage(`Choisissez un prestataire pour ${group.name}.`);setStatus('error');return;}
    setQuoteBusy(group.key);setMessage('');
    try{const quote=await createDeliveryQuote(token,group.sourceType,group.sourceId,address,{type:type as 'livreur'|'agence',id});setQuotes(old=>({...old,[group.key]:quote}));}
    catch(e){setQuotes(old=>{const copy={...old};delete copy[group.key];return copy;});setMessage(e instanceof Error?e.message:'Impossible de calculer ce devis.');setStatus('error');}
    finally{setQuoteBusy('');}
  }

  async function startPayment() {
    const token = window.localStorage.getItem('token');
    if (!token) { setStatus('error'); setMessage('Connectez-vous pour payer une commande.'); return; }
    if (!items.length) { setStatus('error'); setMessage('Votre panier est vide.'); return; }
    if (!itemsValid) { setStatus('error'); setMessage(metadataReady?'Un ou plusieurs articles ne peuvent plus être commandés. Retournez au panier pour les retirer ou choisir un article disponible.':'Attendez la vérification des articles avant de continuer.'); return; }
    if (delivery && !destinationReady) { setStatus('error'); setMessage('Renseignez la ville, les indications et les coordonnées GPS du lieu de livraison.'); return; }
    if (modePaiementCommande==='especes'&&!cashEligible) {setStatus('error');setMessage('Le paiement en espèces est disponible uniquement si tous les articles livrés l’autorisent.');return;}
    if (delivery) {
      const missing=deliveryGroups.find(group=>!quotes[group.key]||new Date(quotes[group.key].expiresAt).getTime()<=Date.now());
      if(missing){setStatus('error');setMessage(`Le devis de livraison de ${missing.name} doit être calculé ou actualisé avant le paiement.`);return;}
    }
    const paymentWindow = modePaiementCommande==='loka' ? window.open('about:blank', '_blank') : null;
    try {
      setStatus('opening'); setMessage(modePaiementCommande==='loka'?'Initialisation sécurisée du paiement…':'Enregistrement de la commande et réservation du stock…');
      const context = buildContext(items, delivery ? address : null, delivery ? quotes : {}, modePaiementCommande);
      const result = await initiatePayment(token, context);
      if(modePaiementCommande==='especes') { clearCart(); setCreatedOrders(result.commandes||[]); setStatus('success'); setCashConfirmation(true); if(!result.commandes?.length)setMessage(result.message||'Commande confirmée. Le livreur confirmera le paiement en espèces lors de la remise.'); return; }
      if(!result.transactionId||!result.lienPaiement) throw new Error('Le lien de paiement Loka n’a pas été retourné.');
      setTransactionId(result.transactionId); setStatus('pending');
      setMessage('Le paiement est en attente de confirmation. Ne fermez pas cette page : Loka vérifiera le statut auprès du serveur.');
      if (paymentWindow) { paymentWindow.opener = null; paymentWindow.location.href = result.lienPaiement; } else window.location.assign(result.lienPaiement);
    } catch (error) {
      if (paymentWindow && !paymentWindow.closed) paymentWindow.close();
      setStatus('error'); setMessage(error instanceof Error ? error.message : 'Impossible d’initialiser le paiement.');
    }
  }

  if (status === 'success') return <div className="commerce-page"><div className="commerce-success motion-success"><div className="success-orb"><ShieldCheck size={28}/></div><span className="section-eyebrow">{cashConfirmation?'Commande confirmée':'Paiement confirmé'}</span><h2>{cashConfirmation?'Votre commande est enregistrée.':'La commande est maintenant enregistrée.'}</h2><p>{cashConfirmation?'Vous réglerez en espèces au livreur lors de la remise. Le livreur devra confirmer le montant encaissé en même temps que la validation de livraison.':'La confirmation affichée ici provient du serveur. Le vendeur doit encore traiter la commande et la livraison suit son propre cycle.'}</p>{createdOrders.length>0&&<div className="checkout-created-orders"><strong>{createdOrders.length>1?'Vos commandes':'Votre commande'}</strong>{createdOrders.map(order=><a className="checkout-created-order" key={order.id} href={appPath(`/commande/${order.id}`)}><span>{order.nomEspace||'Votre établissement'} · {order.reference}</span><b>Suivre <span aria-hidden="true">→</span></b></a>)}</div>}<div className="success-actions">{createdOrders.length===1?<a className="button button-primary" href={appPath(`/commande/${createdOrders[0].id}`)}>Suivre ma commande</a>:<a className="button button-primary" href={appPath('/')}>Continuer mes découvertes</a>}</div></div></div>;

  return <div className="commerce-page">
    <div className="commerce-heading"><div><button className="back-action" onClick={() => history.back()}><ArrowLeft size={16}/> Retour</button><span className="section-eyebrow">Paiement</span><h2>Finaliser la commande</h2><p>Payez maintenant sur Loka ou choisissez les espèces à la livraison lorsque tous les articles le permettent.</p></div><span className="secure-label"><ShieldCheck size={13}/> Sécurisé</span></div>
    <div className="checkout-layout">
      <main className="checkout-main">
        <section className="checkout-section"><div className="checkout-section-title"><div><span>01</span><div><h3>Livraison</h3><p>Chaque établissement calcule un devis depuis son adresse de départ confirmée.</p></div></div></div>
          <label className="delivery-option"><Truck size={19}/><div><strong>{delivery ? 'Livraison demandée' : 'Retrait / sans livraison'}</strong><span>{delivery ? 'Choisissez un prestataire et confirmez le tarif de chaque établissement.' : !metadataReady?'Vérification des articles en cours…':metadataError?'Les conditions de certains articles ne peuvent pas être vérifiées.':'Aucune adresse de livraison ne sera transmise.'}</span></div><input type="checkbox" disabled={!deliveryEligible} checked={delivery} onChange={(e) => {setDelivery(e.target.checked);setQuotes({});setMessage('');}}/></label>
          {metadataError&&<div className="commerce-inline-state error" role="alert">{metadataError} <a href={appPath('/panier')}>Retourner au panier</a></div>}{delivery && <div className="checkout-field" style={{marginTop:12}}><span>Comment trouver le lieu ?</span><textarea value={address.details} onChange={(e) => setAddress({...address, details:e.target.value})} placeholder="Ex. après la pharmacie…, deuxième von à droite…, portail bleu…"/><div className="location-row"><MapPin size={14}/><span>Ville : <input value={address.ville || ''} onChange={(e) => setAddress({...address, ville:e.target.value})} placeholder="Ville"/> · Quartier : <input value={address.quartier || ''} onChange={(e) => setAddress({...address, quartier:e.target.value})} placeholder="Quartier"/></span></div><div className="location-row"><span>Latitude : <input type="number" step="any" value={address.latitude??''} onChange={e=>setAddress({...address,latitude:e.target.value===''?null:Number(e.target.value)})} placeholder="GPS"/> · Longitude : <input type="number" step="any" value={address.longitude??''} onChange={e=>setAddress({...address,longitude:e.target.value===''?null:Number(e.target.value)})} placeholder="GPS"/></span></div><button type="button" className="button button-secondary" onClick={()=>{if(!navigator.geolocation){setLocationMessage('La géolocalisation n’est pas disponible sur cet appareil.');return;}setLocationMessage('Recherche de votre position…');navigator.geolocation.getCurrentPosition(pos=>{setAddress(old=>({...old,latitude:pos.coords.latitude,longitude:pos.coords.longitude}));setLocationMessage('Position capturée. Vérifiez qu’elle correspond bien à l’adresse de livraison.');},()=>setLocationMessage('Position indisponible. Autorisez la géolocalisation ou saisissez les coordonnées.'),{enableHighAccuracy:true,timeout:12000,maximumAge:0});}}><LocateFixed size={14}/> Utiliser ma position</button>{locationMessage&&<small>{locationMessage}</small>}
            {!destinationReady&&<small>La recherche de prestataires nécessite une destination GPS précise.</small>}
            {deliveryGroups.map(group=>{const providers=options[group.key]||[];const selected=selectedProviders[group.key]||'';const quote=quotes[group.key];return <article className="checkout-delivery-provider" key={group.key}><div><strong>{group.name}</strong><small>{group.sourceType==='vente'?'Boutique':'Restaurant'}</small></div>{loadingOptions?<small><RefreshCw size={13}/> Recherche des prestataires…</small>:providers.length===0?<p className="commerce-inline-state error">{optionErrors[group.key]||'Aucun prestataire disponible pour cette destination.'}</p>:<><label>Prestataire<select className="input" value={selected} onChange={e=>{setSelectedProviders(old=>({...old,[group.key]:e.target.value}));setQuotes(old=>{const copy={...old};delete copy[group.key];return copy;});}}>{providers.map(p=><option key={`${p.type}:${p.id}`} value={`${p.type}:${p.id}`}>{p.nom} · {p.type==='agence'?'Agence':p.moyenTransport||'Livreur'}</option>)}</select></label><button type="button" className="button button-secondary" disabled={quoteBusy===group.key||!selected||!destinationReady} onClick={()=>getQuote(group)}>{quoteBusy===group.key?'Calcul…':quote?'Actualiser le devis':'Calculer le tarif'}</button>{quote&&<div className="commerce-inline-state success"><strong>{groupItemsAreFree(items,group)?'Pris en charge par l’établissement':money(quote.montant)}</strong> · {quote.distanceKm.toFixed(1)} km (distance GPS directe) · valable jusqu’à {new Date(quote.expiresAt).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</div>}</>}</article>;})}
          </div>}
        </section>
        <section className="checkout-section"><div className="checkout-section-title"><div><span>02</span><div><h3>Moyen de paiement</h3><p>Choisissez de régler maintenant sur Loka ou en espèces à la réception, lorsque tous les articles le permettent.</p></div></div></div><div className="checkout-payment-choices"><label className={modePaiementCommande==='loka'?'selected':''}><input type="radio" name="modePaiement" checked={modePaiementCommande==='loka'} onChange={()=>setModePaiementCommande('loka')}/><CreditCard size={18}/><span><strong>Payer sur Loka</strong><small>Régler la commande maintenant par les moyens disponibles dans FedaPay.</small></span></label>{cashEligible&&<label className={modePaiementCommande==='especes'?'selected':''}><input type="radio" name="modePaiement" checked={modePaiementCommande==='especes'} onChange={()=>setModePaiementCommande('especes')}/><Truck size={18}/><span><strong>Payer en espèces à la livraison</strong><small>Le livreur confirme le montant reçu au moment de la remise.</small></span></label>}</div>{!cashEligible&&delivery&&<small>Le paiement en espèces n’est pas proposé : un ou plusieurs articles ne l’autorisent pas.</small>}{delivery&&deliveryGroups.some(g=>groupHasMixedShipping(items,g))&&<small>Votre panier contient des articles avec livraison gratuite et d’autres avec livraison payante. Les frais du groupe sont offerts uniquement si tous ses articles sont éligibles à la livraison gratuite.</small>}<p className="checkout-note"><ShieldCheck size={14}/> Le paiement sur Loka est confirmé par webhook. Le paiement en espèces est confirmé par le livreur avec un reçu lié à la remise.</p></section>
        {message && <div className={`commerce-inline-state ${status === 'error' ? 'error' : ''}`}>{message}</div>}
      </main>
      <aside className="order-summary checkout-summary"><span className="section-eyebrow">{modePaiementCommande==='especes'?'À régler à la livraison':'À payer'}</span><h3>Votre commande</h3>{items.map(i => <div key={i.id}><span>{i.name} × {i.quantity}</span><b>{money(i.unitPrice * i.quantity)}</b></div>)}<div className="summary-total"><span>Total produits</span><strong>{money(subtotal)}</strong></div>{delivery&&<><div className="summary-total"><span>Frais de livraison à votre charge</span><strong>{money(deliveryTotal)}</strong></div>{deliveryGroups.some(g=>!quotes[g.key])&&<small>Un ou plusieurs devis restent à confirmer.</small>}</>}<div className="summary-total"><span>Total à payer</span><strong>{money(totalToPay)}</strong></div><button className="button button-primary summary-cta" onClick={startPayment} disabled={!itemsValid || (delivery&&!deliveryEligible) || status === 'opening' || status === 'pending' || (delivery&&deliveryGroups.some(g=>!quotes[g.key]||new Date(quotes[g.key].expiresAt).getTime()<=Date.now()))}>{!metadataReady ? 'Vérification du panier…' : status === 'opening' ? 'Initialisation…' : status === 'pending' ? 'Paiement en attente…' : modePaiementCommande==='especes'?`Confirmer · ${money(totalToPay)} à régler au livreur`:`Payer · ${money(totalToPay)}`}</button><div className="checkout-trust"><ShieldCheck size={15}/><span>{modePaiementCommande==='especes'?'La commande est enregistrée par le serveur. Le livreur confirmera le montant encaissé en même temps que la remise.':'La réussite du paiement dépend uniquement de la confirmation backend/webhook.'}</span></div></aside>
    </div>
  </div>;
}
