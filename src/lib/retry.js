// retry.js — Réessai avec backoff exponentiel et délai d'attente (timeout).
import { config } from './config.js';
import { logger } from './logger.js';

/** Rejette si la promesse dépasse `ms` millisecondes. */
export function withTimeout(promise, ms = config.timeoutMs, label = 'appel') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Délai dépassé (${ms} ms) : ${label}`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/**
 * Exécute `fn` avec réessais. `isRetryable` décide si l'erreur justifie un nouvel essai.
 * Retourne directement le résultat ; lève la dernière erreur si tout échoue.
 */
export async function withRetry(fn, {
  retries = config.maxRetries,
  baseDelayMs = 800,
  label = 'appel',
  isRetryable = () => true,
} = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      lastError = err;
      const retryable = isRetryable(err);
      logger.warn(`${label} : tentative ${attempt}/${retries} échouée${retryable ? '' : ' (non récupérable)'} — ${err.message}`);
      if (!retryable || attempt === retries) break;
      await new Promise((r) => setTimeout(r, baseDelayMs * 2 ** (attempt - 1)));
    }
  }
  throw lastError;
}

/** Les erreurs réseau, les 429 (texte ou code) et les 5xx méritent un nouvel essai, pas les 4xx. */
export function defaultIsRetryable(err) {
  const msg = String(err?.message || '');
  const status = Number(err?.status ?? err?.code ?? 0);
  if (status === 429 || (status >= 500 && status < 600)) return true;
  // Le SDK transmet parfois le code en texte : « status 429 », « Too many requests », etc.
  if (/status 429|429|too many|rate limit|quota/i.test(msg)) return true;
  return /network|fetch|timeout|ECONN|socket|délai/i.test(msg);
}
