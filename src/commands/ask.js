// ask.js — Assistant de recherche : cherche sur le web, puis synthétise une réponse sourcée.
// Deux étapes : web_search (mis en cache) -> complétion LLM contrainte aux résultats trouvés.
import { callSdk } from '../lib/client.js';
import { runSearch } from './search.js';
import { logger } from '../lib/logger.js';

const SYSTEM_RESEARCH = `Tu es un assistant de recherche rigoureux.
Tu réponds UNIQUEMENT à partir des résultats de recherche fournis dans la question.
Règles impératives :
1. Cite chaque information avec son numéro de source entre crochets, ex. [2].
2. Termine par une section "Sources :" listant les URLs numérotées réellement utilisées.
3. Si les résultats ne suffisent pas à répondre, dis-le explicitement au lieu d'inventer.
4. Réponds dans la langue de la question.`;

/**
 * Question ouverte + synthèse sourcée à partir du web.
 * @param {string} question
 * @param {object} opts { count, recencyDays, thinking }
 * @returns {Promise<{answer: string, sources: Array<{title,url}>, model: string}>}
 */
export async function runAsk(question, opts = {}) {
  const count = opts.count ?? 8;
  const recencyDays = opts.recencyDays ?? null;

  logger.info(`Recherche web (« ${question} », ${count} résultats)…`);
  const results = await runSearch(question, { count, recencyDays });
  if (results.length === 0) {
    throw new Error('Aucun résultat de recherche : impossible de synthétiser une réponse sourcée.');
  }
  logger.info(`${results.length} résultats trouvés, synthèse en cours…`);

  const context = results.map((r, i) =>
    `[${i + 1}] ${r.title}\nURL : ${r.url}\nExtrait : ${r.snippet || '(aucun extrait)'}`
  ).join('\n\n');

  const answer = await callSdk('ask.synthese', async (zai) => {
    const completion = await zai.chat.completions.create({
      messages: [
        { role: 'assistant', content: SYSTEM_RESEARCH },
        {
          role: 'user',
          content: `Question : ${question}\n\nRésultats de recherche :\n\n${context}`,
        },
      ],
      thinking: { type: opts.thinking ? 'enabled' : 'disabled' },
    });
    const content = completion.choices?.[0]?.message?.content;
    if (!content?.trim()) throw new Error('Synthèse vide du modèle');
    return content;
  }, { retries: 2 });

  return {
    answer,
    sources: results.map((r) => ({ title: r.title, url: r.url })),
    model: 'chat.completions (synthèse)',
  };
}
