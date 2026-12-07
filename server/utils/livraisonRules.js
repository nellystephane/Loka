const normaliserZone = (value) => String(value || '').trim().toLocaleLowerCase('fr');

const zoneCompatible = (zones, ville) => {
  const cible = normaliserZone(ville);
  if (!cible) return false;
  return (zones || []).some((item) => {
    const zone = normaliserZone(item);
    return zone && (zone === cible || cible.includes(zone) || zone.includes(cible));
  });
};

const echapperRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sanitiserCodesLivraison = (source, role) => {
  const data = source?.toObject ? source.toObject() : { ...source };
  if (!['vendeur','client_vendeur'].includes(role)) delete data.codeRecuperation;
  if (!['client','client_vendeur'].includes(role)) delete data.codeLivraison;
  if (role === 'livreur' || role === 'agence') { delete data.codeRecuperation; delete data.codeLivraison; }
  return data;
};

const repartitionTarifValide = ({ total, montantClient, montantVendeur, montantLivreur }) => {
  const values = [total, montantClient, montantVendeur, montantLivreur].map(Number);
  if (values.some((v) => !Number.isFinite(v) || v < 0)) return false;
  const [t, client, vendeur, livreur] = values;
  return Math.round((client + vendeur) * 100) === Math.round(t * 100)
    && Math.round(livreur * 100) === Math.round(t * 100);
};


const calculerEstimationTarif = ({ distanceKm, tarifBase, supplementKm, distanceIncluseKm = 0 }) => {
  const base = tarifBase === null || tarifBase === undefined || tarifBase === '' ? null : Number(tarifBase);
  const supplementParKm = supplementKm === null || supplementKm === undefined || supplementKm === '' ? null : Number(supplementKm);
  const distance = distanceKm === null || distanceKm === undefined ? null : Number(distanceKm);
  const incluse = Number(distanceIncluseKm) || 0;
  if (distance === null || !Number.isFinite(distance) || base === null || !Number.isFinite(base) || base < 0 || supplementParKm === null || !Number.isFinite(supplementParKm) || supplementParKm < 0) {
    return { statut:'a_confirmer', base, distanceKm:distance, supplement:null, total:null };
  }
  const supplement = Math.max(0, Math.ceil(Math.max(0, distance-incluse))*supplementParKm);
  return { statut:'estimation', base, distanceKm:distance, supplement, total:base+supplement };
};


const paiementEspecesAutorise = ({ livraisonDemandee = false, articles = [] } = {}) =>
  livraisonDemandee === true && Array.isArray(articles) && articles.length > 0 && articles.every(article => article?.paiementALaLivraisonPossible === true);

const livraisonPriseEnCharge = ({ livraisonDemandee = false, articles = [] } = {}) =>
  livraisonDemandee === true && Array.isArray(articles) && articles.length > 0 && articles.every(article => article?.livraisonGratuite === true) ? 'vendeur' : 'client';

const calculerMontantAEncaisser = ({ sousTotal = 0, partClientLivraison = 0 } = {}) => {
  const total = Number(sousTotal) + Number(partClientLivraison);
  if (!Number.isFinite(total) || total < 0) throw new Error('Montant à encaisser invalide.');
  return Math.round(total);
};

const TRANSITIONS_LIVRAISON = Object.freeze({
  assignée: ['en_cours'],
  en_cours: [], // Le retrait validé par OTP seul fait passer à en_route.
  en_route: ['arrivée'],
  arrivée: [],
});

const transitionAutorisee = (actuel, suivant) => (TRANSITIONS_LIVRAISON[actuel] || []).includes(suivant);

const calculerRepartitionProportionnelle = (montantTotal, poids) => {
  const total = Number(montantTotal);
  const valeurs = (poids || []).map((v) => Math.max(0, Number(v) || 0));
  const somme = valeurs.reduce((a, b) => a + b, 0);
  if (!Number.isFinite(total) || total < 0 || somme <= 0) return valeurs.map(() => 0);
  let reste = total;
  return valeurs.map((v, i) => {
    const part = i === valeurs.length - 1 ? reste : Math.round(total * v / somme);
    reste -= part;
    return Math.max(0, part);
  });
};

module.exports = { normaliserZone, zoneCompatible, echapperRegex, sanitiserCodesLivraison, repartitionTarifValide, calculerEstimationTarif, paiementEspecesAutorise, livraisonPriseEnCharge, calculerMontantAEncaisser, TRANSITIONS_LIVRAISON, transitionAutorisee, calculerRepartitionProportionnelle };
