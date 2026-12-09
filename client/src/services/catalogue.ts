export type ProduitPayload = {
  nom: string;
  description: string;
  categorie: string;
  categorieId?: string | null;
  prix: number;
  quantiteDisponible: number;
  photos?: string[];
  video?: string;
  variantes?: { nom: string; valeurs: string[] }[];
  attributs?: Record<string, string | string[]>;
  tags?: string[];
  collections?: string[];
  etat?: 'neuf' | 'occasion';
  marque?: string;
  modele?: string;
  livraisonPossible?: boolean;
  livraisonGratuite?: boolean;
  paiementALaLivraisonPossible?: boolean;
};

import { API_BASE, httpErrorMessage } from './apiConfig';
const authHeaders = (token: string) => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${token}` });

async function request(path: string, options: RequestInit, fallbackMessage: string) {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new Error('Impossible de joindre le serveur Loka. Vérifiez votre connexion puis réessayez.');
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(httpErrorMessage(response.status, body, fallbackMessage));
  }
  return response.json();
}

export const getBoutiqueCategories = (token: string) => request('/api/catalogue-boutique/categories', { headers: { Authorization: `Bearer ${token}` } }, 'Impossible de charger les catégories.');
export const createBoutiqueCategory = (payload: { nom: string; description?: string }, token: string) => request('/api/catalogue-boutique/categories', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload) }, 'Impossible de créer la catégorie.');
export const getBoutiqueCollections = (token: string) => request('/api/catalogue-boutique/collections', { headers: { Authorization: `Bearer ${token}` } }, 'Impossible de charger les collections.');
export const createBoutiqueCollection = (payload: { nom: string; description?: string; produits?: string[]; mode?: 'manuel' | 'automatique' }, token: string) => request('/api/catalogue-boutique/collections', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload) }, 'Impossible de créer la collection.');
export const getProductSchemaSuggestions = (type: string, token: string) => request(`/api/catalogue-boutique/schema?type=${encodeURIComponent(type)}`, { headers: { Authorization: `Bearer ${token}` } }, 'Impossible de charger les champs suggérés.');
export const createProduct = (payload: ProduitPayload, token: string) => request('/api/produits', { method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload) }, 'Impossible de créer le produit.');

/* ── Gestion du catalogue par le professionnel (liste, modification, suppression) ── */
export type CatalogKind = 'produit' | 'plat' | 'chambre';
export type CatalogItem = {
  _id: string;
  nom: string;
  description?: string;
  categorie?: string;
  type?: string;
  prix?: number;
  prixParNuit?: number;
  photos?: string[];
  quantiteDisponible?: number;
  statut?: string;
  disponible?: boolean;
  livraisonPossible?: boolean;
  livraisonGratuite?: boolean;
  paiementALaLivraisonPossible?: boolean;
  [key: string]: unknown;
};

const COLLECTION: Record<CatalogKind, { base: string; key: string; label: string }> = {
  produit: { base: '/api/produits', key: 'produits', label: 'vos produits' },
  plat: { base: '/api/plats', key: 'plats', label: 'votre carte' },
  chambre: { base: '/api/chambres', key: 'chambres', label: 'vos chambres' }
};

export async function listMyCatalog(kind: CatalogKind, token: string): Promise<CatalogItem[]> {
  const { base, key, label } = COLLECTION[kind];
  const data = await request(`${base}/moi`, { headers: { Authorization: `Bearer ${token}` } }, `Impossible de charger ${label}.`);
  return Array.isArray(data?.[key]) ? data[key] : [];
}
export const updateCatalogItem = (kind: CatalogKind, id: string, payload: Record<string, unknown>, token: string) =>
  request(`${COLLECTION[kind].base}/${encodeURIComponent(id)}`, { method: 'PUT', headers: authHeaders(token), body: JSON.stringify(payload) }, 'Impossible d’enregistrer les modifications.');
export const createCatalogItem = (kind: CatalogKind, payload: Record<string, unknown>, token: string) =>
  request(COLLECTION[kind].base, { method: 'POST', headers: authHeaders(token), body: JSON.stringify(payload) }, 'Impossible d’enregistrer cet élément.');
export const deleteCatalogItem = (kind: CatalogKind, id: string, token: string) =>
  request(`${COLLECTION[kind].base}/${encodeURIComponent(id)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }, 'Impossible de supprimer cet élément.');
