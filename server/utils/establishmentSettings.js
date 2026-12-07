const DAYS = new Set(['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']);
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function validateWeeklyHours(value) {
  if (!Array.isArray(value)) return 'Les horaires doivent être une liste de jours.';
  if (value.length > 7) return 'Les horaires ne peuvent pas contenir plus de sept jours.';
  const seen = new Set();
  for (const row of value) {
    if (!row || !DAYS.has(row.jour) || seen.has(row.jour)) return 'Un jour des horaires est invalide ou répété.';
    seen.add(row.jour);
    if (typeof row.ferme !== 'undefined' && typeof row.ferme !== 'boolean') return 'Le statut ouvert/fermé d’un jour est invalide.';
    if (!row.ferme) {
      const ouverture = String(row.ouverture || '');
      const fermeture = String(row.fermeture || '');
      if (!ouverture && !fermeture) continue; // Jour non configuré : aucune plage n'est publiée.
      if (!TIME.test(ouverture) || !TIME.test(fermeture)) return `Les heures d’ouverture et de fermeture du ${row.jour} sont invalides.`;
    }
  }
  return null;
}

function validateContact(value) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) return 'Les coordonnées de contact sont invalides.';
  if (value.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value.email))) return 'L’adresse e-mail de l’établissement est invalide.';
  if (value.telephone && String(value.telephone).length > 40) return 'Le numéro de téléphone est trop long.';
  if (value.siteWeb && String(value.siteWeb).length > 200) return 'L’adresse du site web est trop longue.';
  return null;
}

function validateHotelHours(value) {
  if (value == null) return null;
  if (typeof value !== 'object' || Array.isArray(value)) return 'Les horaires d’accueil sont invalides.';
  if (value.checkIn && !TIME.test(String(value.checkIn))) return 'L’heure d’arrivée est invalide.';
  if (value.checkOut && !TIME.test(String(value.checkOut))) return 'L’heure de départ est invalide.';
  if (value.accueil24h24 != null && typeof value.accueil24h24 !== 'boolean') return 'Le réglage d’accueil 24 h/24 est invalide.';
  return null;
}

module.exports = { validateWeeklyHours, validateContact, validateHotelHours };
