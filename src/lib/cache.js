// cache.js — Cache disque simple pour les réponses coûteuses (recherche, chat).
// Chaque entrée est un JSON { expires, value } daté ; au-delà du TTL, l'entrée est ignorée.
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import { CACHE_DIR, config, ensureDirs } from './config.js';
import { logger } from './logger.js';

let disabled = false;

/** Désactive le cache (flag global --no-cache du CLI). */
export function disableCache() {
  disabled = true;
}

function keyOf(namespace, payload) {
  const hash = crypto.createHash('sha256')
    .update(JSON.stringify([namespace, payload]))
    .digest('hex')
    .slice(0, 24);
  return path.join(CACHE_DIR, `${namespace}-${hash}.json`);
}

/** Retourne la valeur en cache si fraîche, sinon null. */
export function cacheGet(namespace, payload) {
  if (disabled || config.cacheTtl <= 0) return null;
  try {
    const entry = JSON.parse(fs.readFileSync(keyOf(namespace, payload), 'utf8'));
    if (entry.expires > Date.now()) {
      logger.debug(`cache : entrée ${namespace} réutilisée`);
      return entry.value;
    }
  } catch {
    /* absence ou corruption du cache : on recalcule */
  }
  return null;
}

/** Stocke une valeur avec le TTL configuré. */
export function cacheSet(namespace, payload, value) {
  if (disabled || config.cacheTtl <= 0) return;
  try {
    ensureDirs(CACHE_DIR);
    fs.writeFileSync(keyOf(namespace, payload), JSON.stringify({
      expires: Date.now() + config.cacheTtl * 1000,
      value,
    }));
  } catch (e) {
    logger.debug(`cache : écriture impossible (${e.message})`);
  }
}

/** Enveloppe `fn` : rend la valeur en cache si disponible, sinon calcule puis stocke. */
export async function cached(namespace, payload, fn) {
  const hit = cacheGet(namespace, payload);
  if (hit !== null) return hit;
  const value = await fn();
  cacheSet(namespace, payload, value);
  return value;
}
