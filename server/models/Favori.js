const mongoose = require('mongoose');

const favoriSchema = new mongoose.Schema({
  utilisateur: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['annonce', 'produit', 'boutique', 'restaurant', 'hotel', 'livreur', 'agence'], required: true },
  cible: { type: mongoose.Schema.Types.ObjectId, required: true },
}, { timestamps: true });

favoriSchema.index({ utilisateur: 1, type: 1, cible: 1 }, { unique: true });
favoriSchema.index({ utilisateur: 1, createdAt: -1 });

module.exports = mongoose.model('Favori', favoriSchema);
