const mongoose = require('mongoose');

const adresseSchema = new mongoose.Schema({
  ville: { type: String, trim: true, default: '' },
  quartier: { type: String, trim: true, default: '' },
  details: { type: String, trim: true, default: '' },
  latitude: { type: Number, min: -90, max: 90, required: true },
  longitude: { type: Number, min: -180, max: 180, required: true },
  mapUrl: { type: String, trim: true, default: '' },
  formattedAddress: { type: String, trim: true, default: '' }
}, { _id: false });

const schema = new mongoose.Schema({
  client: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  sourceType: { type: String, enum: ['vente', 'restauration'], required: true },
  sourceId: { type: mongoose.Schema.Types.ObjectId, required: true },
  providerType: { type: String, enum: ['livreur', 'agence'], required: true },
  providerId: { type: mongoose.Schema.Types.ObjectId, required: true },
  origine: { type: adresseSchema, required: true },
  destination: { type: adresseSchema, required: true },
  distanceKm: { type: Number, required: true, min: 0 },
  modeDistance: { type: String, enum: ['directe_gps'], default: 'directe_gps' },
  tarifBase: { type: Number, required: true, min: 0 },
  supplementKm: { type: Number, required: true, min: 0 },
  distanceIncluseKm: { type: Number, required: true, min: 0 },
  montant: { type: Number, required: true, min: 0 },
  devise: { type: String, default: 'XOF' },
  statut: { type: String, enum: ['actif', 'reserve', 'consomme', 'echec'], default: 'actif', index: true },
  expiresAt: { type: Date, required: true },
  transactionPaiement: { type: mongoose.Schema.Types.ObjectId, ref: 'TransactionPaiement', default: null }
}, { timestamps: true });

schema.index({ expiresAt: 1 });
schema.index({ client: 1, sourceType: 1, sourceId: 1, statut: 1 });
module.exports = mongoose.model('DevisLivraison', schema);
