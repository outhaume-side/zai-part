// client.js — Instance unique du SDK, partagée par toutes les commandes.
// Le SDK doit rester côté backend : ce module ne doit jamais être importé par du code client/navigateur.
import ZAI from 'z-ai-web-dev-sdk';
import { config } from './config.js';
import { withTimeout, withRetry, defaultIsRetryable } from './retry.js';
import { logger } from './logger.js';

let instance = null;

/**
 * Crée le client ZAI à partir de la variable d'environnement ZAI_CONFIG_JSON
 * si elle est définie (JSON { baseUrl, apiKey, ... }). Utile sur les plateformes
 * d'hébergement sans fichier .z-ai-config ni disque inscriptible (Vercel, etc.).
 * Sinon, retombe sur le fichier .z-ai-config standard (cwd, ~, /etc).
 */
function createClient() {
  const raw = process.env.ZAI_CONFIG_JSON;
  if (raw && raw.trim()) {
    try {
      const cfg = JSON.parse(raw);
      if (!cfg.baseUrl || !cfg.apiKey) throw new Error('baseUrl/apiKey manquants');
      logger.debug('client ZAI créé depuis ZAI_CONFIG_JSON');
      return new ZAI(cfg);
    } catch (e) {
      logger.warn(`ZAI_CONFIG_JSON invalide (${e.message}) : retombe sur le fichier .z-ai-config`);
    }
  }
  return ZAI.create();
}

/** Crée (une seule fois) le client ZAI et le réutilise ensuite. */
export async function getClient() {
  if (!instance) {
    instance = await createClient();
    logger.debug('client ZAI prêt (instance partagée)');
  }
  return instance;
}

/** Appel SDK générique : timeout + réessais appliqués autour de `fn(zai)`. */
export async function callSdk(label, fn, opts = {}) {
  return withRetry(
    async () => withTimeout(fn(await getClient()), config.timeoutMs, label),
    { label, isRetryable: defaultIsRetryable, ...opts },
  );
}
