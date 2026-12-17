// client.js — petites aides d'appel API utilisées par tous les panneaux.
// URLs relatives uniquement (l'app est servie sur une seule origine).

export async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({ ok: false, error: `Réponse illisible (HTTP ${res.status})` }));
  if (!res.ok || data.ok === false) throw new Error(data.error || `Erreur HTTP ${res.status}`);
  return data;
}

export async function getJson(url) {
  const res = await fetch(url);
  const data = await res.json().catch(() => ({ ok: false, error: `Réponse illisible (HTTP ${res.status})` }));
  if (!res.ok || data.ok === false) throw new Error(data.error || `Erreur HTTP ${res.status}`);
  return data;
}

export async function deleteJson(url) {
  const res = await fetch(url, { method: 'DELETE' });
  const data = await res.json().catch(() => ({ ok: false, error: `Réponse illisible (HTTP ${res.status})` }));
  if (!res.ok || data.ok === false) throw new Error(data.error || `Erreur HTTP ${res.status}`);
  return data;
}

/** POST qui attend un fichier binaire (audio). Lève une erreur si l'API renvoie du JSON d'erreur. */
export async function postForBinary(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {}),
  });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || type.includes('application/json')) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `Erreur HTTP ${res.status}`);
  }
  return new Blob([await res.arrayBuffer()], { type });
}

export function nowTime() {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}
