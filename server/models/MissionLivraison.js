const mongoose = require('mongoose');
const stopSchema = new mongoose.Schema({
  type: { type: String, enum: ['pickup', 'dropoff'], required: true },
  ordre: { type: Number, required: true },
  utilisateur: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  commande: { modele: String, id: mongoose.Schema.Types.ObjectId },
  demandeLivraison: { type: mongoose.Schema.Types.ObjectId, ref: 'DemandeLivraison', default: null },
  adresse: { ville:String, quartier:String, details:String, latitude:Number, longitude:Number, mapUrl:String },
  montantAlloue: { type: Number, default: 0 },
  valideeLe: { type: Date, default: null }
}, {_id:true});
const schema = new mongoose.Schema({
  createur: { type: mongoose.Schema.Types.ObjectId, ref:'User', required:true },
  livreur: { type: mongoose.Schema.Types.ObjectId, ref:'User', default:null },
  agence: { type: mongoose.Schema.Types.ObjectId, ref:'AgenceLivraison', default:null },
  agenceStatut: { type: String, enum: ['proposee', 'acceptee', 'refusee', null], default: null },
  stops: { type:[stopSchema], default:[] },
  montantTotal: { type:Number, default:0, min:0 },
  statut: { type:String, enum:['en_attente','assignée','en_route','terminée','annulée'], default:'en_attente' },
  partageFrais: { type:String, enum:['proportionnel','fixe','gratuit'], default:'proportionnel' },
  affectationProposeeLe: { type: Date, default: null },
  affectationAccepteeLe: { type: Date, default: null },
  arretCourant: { type: Number, default: 0, min: 0 },
  termineeLe: { type: Date, default: null },
  annuleeLe: { type: Date, default: null },
  historique: [{ statut: String, par: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, date: { type: Date, default: Date.now }, note: String }]
},{timestamps:true});
schema.index({ livreur:1, statut:1 });
module.exports = mongoose.model('MissionLivraison', schema);
