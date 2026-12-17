// search.js — Recherche web via la fonction "web_search" du SDK, avec cache.
import { callSdk } from '../lib/client.js';
import { cached } from '../lib/cache.js';

/**
 * Recherche sur le web.
 * @param {string} query Requête.
 * @param {object} opts { count: nombre de résultats, recencyDays: fraîcheur max en jours }
 * @returns {Promise<Array<{title,url,snippet,date?}>>}
 */
export async function runSearch(query, opts = {}) {
  const count = opts.count ?? 8;
  const recencyDays = opts.recencyDays ?? null;

  const params = { query, num: count };
  if (recencyDays) params.recency_days = recencyDays;

  return cached('web_search', params, () => callSdk('web_search', async (zai) => {
    const raw = await zai.functions.invoke('web_search', params);
    const list = Array.isArray(raw) ? raw : raw?.results ?? raw?.data ?? [];
    return list.map((r) => ({
      title: r.title || r.name || '(sans titre)',
      url: r.url || r.link || '',
      snippet: r.snippet || r.content || r.description || '',
      date: r.date || r.publish_date || null,
    }));
  }, { retries: 3, baseDelayMs: 2000 }));
}

/** Mise en forme lisible pour le terminal. */
export function formatResults(results) {
  return results.map((r, i) => {
    const lines = [`  ${i + 1}. ${r.title}`, `     ${r.url}`];
    if (r.date) lines.push(`     Date : ${r.date}`);
    if (r.snippet) lines.push(`     ${r.snippet.slice(0, 220)}${r.snippet.length > 220 ? '…' : ''}`);
    return lines.join('\n');
  }).join('\n\n');
}
