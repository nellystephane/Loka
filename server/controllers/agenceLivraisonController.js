const AgenceLivraison = require('../models/AgenceLivraison');
const Livreur = require('../models/Livreur');
const priorite = require('../utils/tarificationPro').priorite;
const DemandeLivraison = require('../models/DemandeLivraison');
const { zoneCompatible, sanitiserCodesLivraison } = require('../utils/livraisonRules');
const { creerNotification } = require('../utils/notifier');

const annuaire = async(req,res)=>{try{const agences=await AgenceLivraison.find({statut:'active'}).select('nom description zones telephone tarifBase supplementKm distanceIncluseKm statut abonnementPro createdAt').sort({'abonnementPro.priorite':-1,createdAt:-1}).limit(50).lean();res.json({agences});}catch(e){res.status(500).json({message:'Impossible de charger les agences de livraison.'});}};

const profilPublic = async(req,res)=>{try{const agence=await AgenceLivraison.findOne({_id:req.params.id,statut:'active'}).select('nom description zones telephone tarifBase supplementKm distanceIncluseKm statut abonnementPro createdAt').lean();if(!agence)return res.status(404).json({message:'Agence de livraison introuvable.'});res.json(agence);}catch(e){res.status(500).json({message:'Impossible de charger cette agence.'});}};

const creer = async (req,res)=>{ try { const {nom,description,zones,telephone,tarifBase,supplementKm,distanceIncluseKm}=req.body||{}; if(!nom) return res.status(400).json({message:'Nom obligatoire.'}); if(zones!==undefined&&(!Array.isArray(zones)||zones.some(z=>typeof z!=='string'||!z.trim()))) return res.status(400).json({message:'Zones invalides.'}); for(const [k,v] of Object.entries({tarifBase,supplementKm,distanceIncluseKm})) if(v!==undefined&&v!==null&&(!Number.isFinite(Number(v))||Number(v)<0)) return res.status(400).json({message:`${k} invalide.`}); const a=await AgenceLivraison.create({proprietaire:req.user._id,nom,description,zones:Array.isArray(zones)?zones:[],telephone:telephone||'',tarifBase:tarifBase==null?null:Number(tarifBase),supplementKm:supplementKm==null?null:Number(supplementKm),distanceIncluseKm:distanceIncluseKm==null?0:Number(distanceIncluseKm)}); res.status(201).json(a); } catch(e){res.status(500).json({message:'Erreur serveur.'});} };
const modifier = async(req,res)=>{
  try {
    const agence=await AgenceLivraison.findOne({proprietaire:req.user._id});
    if(!agence) return res.status(404).json({message:'Agence introuvable.'});
    for(const field of ['tarifBase','supplementKm','distanceIncluseKm']) if(req.body[field]!==undefined&&req.body[field]!==null&&(!Number.isFinite(Number(req.body[field]))||Number(req.body[field])<0)) return res.status(400).json({message:`${field} invalide.`});
    if(req.body.zones!==undefined&&(!Array.isArray(req.body.zones)||req.body.zones.some(z=>typeof z!=='string'||!z.trim()))) return res.status(400).json({message:'Zones invalides.'});
    for(const field of ['nom','description','zones','telephone','tarifBase','supplementKm','distanceIncluseKm']) if(req.body[field]!==undefined) agence[field]=['tarifBase','supplementKm','distanceIncluseKm'].includes(field)?(req.body[field]===null?null:Number(req.body[field])):req.body[field];
    await agence.save(); res.json(agence);
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible de modifier l’agence.'}); }
};

const moi = async(req,res)=>{ const a=await AgenceLivraison.findOne({proprietaire:req.user._id}).populate('livreurs','nom prenom telephone'); res.json(a); };

const demandes = async (req,res)=>{
  try{
    const agence=await AgenceLivraison.findOne({proprietaire:req.user._id});
    if(!agence) return res.status(404).json({message:'Agence introuvable.'});
    const items=await DemandeLivraison.find({agence:agence._id})
      .populate('client','nom prenom telephone')
      .populate('vendeur','nom prenom telephone')
      .populate('livreur','nom prenom telephone')
      .sort({createdAt:-1});
    res.json(items.map(item=>sanitiserCodesLivraison(item,'agence')));
  }catch(e){console.error(e);res.status(500).json({message:'Impossible de charger les missions de l’agence.'});}
};

const affecterLivreur = async (req,res)=>{
  try {
    const agence=await AgenceLivraison.findOne({proprietaire:req.user._id,statut:'active'});
    if(!agence) return res.status(404).json({message:'Agence introuvable.'});
    const demande=await DemandeLivraison.findOne({_id:req.params.id,agence:agence._id,agenceStatut:'acceptee',statut:'assignée',livreur:null});
    if(!demande) return res.status(404).json({message:'Mission introuvable, déjà affectée ou non attribuée à cette agence.'});
    if(demande.tarifStatut!=='confirme') return res.status(409).json({message:'Le tarif doit être confirmé avant affectation.'});
    if(!['payé','a_la_livraison'].includes(demande.paiementStatut)) return res.status(409).json({message:'Le paiement doit être confirmé ou le mode à la livraison choisi avant affectation.'});
    const livreurId=String(req.body?.livreurId||'');
    if(!livreurId || !agence.livreurs.some(id=>String(id)===livreurId)) return res.status(400).json({message:'Ce livreur n’a pas accepté son rattachement à votre agence.'});
    const livreur=await Livreur.findOne({utilisateur:livreurId,statut:'active',disponibilite:'en_ligne'});
    if(!livreur) return res.status(404).json({message:'Livreur introuvable, inactif ou hors ligne.'});
    if(!zoneCompatible(livreur.zoneCouverture,demande.adresseLivraison?.ville) || !zoneCompatible(agence.zones,demande.adresseLivraison?.ville)) return res.status(409).json({message:'Le livreur ou l’agence ne couvre pas la zone de destination.'});
    if(livreur.missionActive) return res.status(409).json({message:'Ce livreur est déjà engagé sur une mission.'});
    const updated=await DemandeLivraison.findOneAndUpdate({_id:demande._id,agence:agence._id,agenceStatut:'acceptee',statut:'assignée',livreur:null,paiementStatut:{$in:['payé','a_la_livraison']}},{$set:{livreur:livreur.utilisateur,affectationAccepteeLe:null},$push:{historiqueStatuts:{statut:'assignée',par:req.user._id,note:'Mission proposée à un livreur de l’agence, en attente de son acceptation.'}}},{new:true});
    if(!updated) return res.status(409).json({message:'Cette mission a été modifiée entre-temps.'});
    await creerNotification(req.app.get('io'),livreur.utilisateur,'affectation_livraison','Mission proposée par votre agence','Acceptez cette affectation pour commencer la course.','/pro/livraisons');
    res.json(sanitiserCodesLivraison(updated,'agence'));
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible d’affecter le livreur.'}); }
};

const repondreMission = async(req,res)=>{
  try {
    const agence=await AgenceLivraison.findOne({proprietaire:req.user._id,statut:'active'});
    if(!agence) return res.status(404).json({message:'Agence introuvable.'});
    const decision=req.body?.decision;
    if(!['acceptee','refusee'].includes(decision)) return res.status(400).json({message:'Décision invalide.'});
    const demande=await DemandeLivraison.findOne({_id:req.params.id,agence:agence._id,statut:'assignée',agenceStatut:'proposee',livreur:null});
    if(!demande) return res.status(404).json({message:'Proposition de mission introuvable ou déjà traitée.'});
    if(!['payé','a_la_livraison'].includes(demande.paiementStatut)) return res.status(409).json({message:'Le paiement doit être confirmé ou le mode à la livraison choisi.'});
    const update=decision==='acceptee' ? {agenceStatut:'acceptee'} : {agence:null,agenceStatut:'refusee',statut:'en_attente',typeLivraison:'independante',origineAffectation:'client'};
    const updated=await DemandeLivraison.findOneAndUpdate({_id:demande._id,agence:agence._id,agenceStatut:'proposee',livreur:null,paiementStatut:{$in:['payé','a_la_livraison']}},{$set:update,$push:{historiqueStatuts:{statut:decision==='acceptee'?'assignée':'en_attente',par:req.user._id,note:decision==='acceptee'?'Mission acceptée par l’agence.':'Mission refusée par l’agence.'}}},{new:true});
    if(!updated) return res.status(409).json({message:'Cette proposition a été traitée entre-temps.'});
    await creerNotification(req.app.get('io'),demande.vendeur,'mission_agence_reponse','Réponse de l’agence',decision==='acceptee'?'L’agence a accepté votre livraison.':'L’agence a refusé votre livraison.','/pro/livraisons');
    res.json(sanitiserCodesLivraison(updated,'agence'));
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible de répondre à la proposition.'}); }
};

// L'agence envoie une invitation ; le livreur reste libre de l'accepter ou non.
const ajouterLivreur = async(req,res)=>{
  try {
    const a=await AgenceLivraison.findOne({proprietaire:req.user._id,statut:'active'});
    if(!a) return res.status(404).json({message:'Agence introuvable ou inactive.'});
    const l=await Livreur.findOne({utilisateur:req.body?.livreurId,statut:'active'});
    if(!l) return res.status(404).json({message:'Profil livreur introuvable ou inactif.'});
    if(!a.zones?.length || !a.zones.some(z=>zoneCompatible(l.zoneCouverture,z))) return res.status(409).json({message:'Aucune zone de couverture commune entre l’agence et ce livreur.'});
    if(a.livreurs.some(x=>String(x)===String(l.utilisateur))) return res.status(409).json({message:'Ce livreur appartient déjà à votre agence.'});
    const pending=a.invitationsLivreurs.find(x=>String(x.livreur)===String(l.utilisateur)&&x.statut==='en_attente');
    if(pending) return res.status(409).json({message:'Une invitation est déjà en attente.'});
    a.invitationsLivreurs.push({livreur:l.utilisateur,statut:'en_attente'});
    await a.save();
    await creerNotification(req.app.get('io'),l.utilisateur,'invitation_agence','Invitation d’agence',`L’agence ${a.nom} vous invite à rejoindre son équipe.`,'/pro/livraisons');
    res.status(201).json({message:'Invitation envoyée. Le livreur doit l’accepter pour rejoindre l’agence.',agence:a});
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible d’envoyer l’invitation.'}); }
};

const mesInvitations = async(req,res)=>{
  try {
    const agences=await AgenceLivraison.find({'invitationsLivreurs.livreur':req.user._id,'invitationsLivreurs.statut':'en_attente','statut':'active'}).select('nom zones invitationsLivreurs');
    res.json(agences.map(a=>({agenceId:a._id,nom:a.nom,zones:a.zones,invitation:a.invitationsLivreurs.find(i=>String(i.livreur)===String(req.user._id)&&i.statut==='en_attente')})));
  } catch(e) { res.status(500).json({message:'Impossible de charger les invitations.'}); }
};

const repondreInvitation = async(req,res)=>{
  try {
    const {agenceId,decision}=req.body||{};
    if(!['acceptee','refusee'].includes(decision)) return res.status(400).json({message:'Réponse d’invitation invalide.'});
    const a=await AgenceLivraison.findOne({_id:agenceId,statut:'active','invitationsLivreurs.livreur':req.user._id,'invitationsLivreurs.statut':'en_attente'});
    if(!a) return res.status(404).json({message:'Invitation introuvable ou déjà traitée.'});
    const invitation=a.invitationsLivreurs.find(i=>String(i.livreur)===String(req.user._id)&&i.statut==='en_attente');
    const profil=await Livreur.findOne({utilisateur:req.user._id,statut:'active'});
    if(decision==='acceptee'&&!profil) return res.status(409).json({message:'Votre profil livreur n’est plus actif.'});
    if(decision==='acceptee'&&(!a.zones?.length||!a.zones.some(z=>zoneCompatible(profil.zoneCouverture,z)))) return res.status(409).json({message:'Votre zone de couverture ne correspond plus à celle de l’agence.'});
    invitation.statut=decision; invitation.repondueLe=new Date();
    if(decision==='acceptee'&&!a.livreurs.some(x=>String(x)===String(req.user._id))) a.livreurs.push(req.user._id);
    await a.save();
    if(decision==='acceptee') await Livreur.updateOne({utilisateur:req.user._id},{$addToSet:{agences:a._id}});
    res.json({message:decision==='acceptee'?'Vous avez rejoint l’agence.':'Invitation refusée.',agenceId:a._id,statut:decision});
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible de traiter l’invitation.'}); }
};

module.exports={creer,modifier,moi,annuaire,profilPublic,demandes,affecterLivreur,ajouterLivreur,mesInvitations,repondreInvitation,repondreMission};
