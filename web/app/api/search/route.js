// POST /api/search — recherche web (réutilise runSearch du toolkit, avec son cache).
// Corps : { query, count?, recencyDays? }
import { runSearch } from '../../../../src/commands/search.js';
import { ok, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = withErrors(async (request) => {
  const body = await request.json();
  const query = String(body?.query || '').trim();
  if (!query) throw new Error('Le champ « query » est requis.');
  const count = Math.min(10, Math.max(1, Number(body?.count) || 8));
  const recencyDays = Number(body?.recencyDays) > 0 ? Number(body.recencyDays) : null;
  const results = await runSearch(query, { count, recencyDays });
  return ok({ results });
});
