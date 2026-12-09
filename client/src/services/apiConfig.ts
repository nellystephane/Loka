/** API publique de Loka. VITE_API_URL peut remplacer cette valeur lors du build. */
export const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || 'https://proxiconnect.onrender.com').replace(/\/$/, '');

/** Message lisible pour une réponse HTTP en échec (serveur endormi, route absente, etc.). */
export function httpErrorMessage(status: number, body: { message?: string } | null | undefined, fallback: string) {
  if (body?.message) return body.message;
  if (status === 502 || status === 503 || status === 504) return 'Le serveur Loka démarre ou est momentanément indisponible. Réessayez dans quelques secondes.';
  if (status === 404) return `${fallback} (service introuvable côté serveur)`;
  return fallback;
}
