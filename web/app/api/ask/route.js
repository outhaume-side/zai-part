// POST /api/ask — question ouverte : recherche web puis synthèse sourcée (runAsk du toolkit).
// Corps : { question, count?, recencyDays?, thinking? }
import { runAsk } from '../../../../src/commands/ask.js';
import { ok, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = withErrors(async (request) => {
  const body = await request.json();
  const question = String(body?.question || '').trim();
  if (!question) throw new Error('Le champ « question » est requis.');
  const count = Math.min(10, Math.max(1, Number(body?.count) || 8));
  const recencyDays = Number(body?.recencyDays) > 0 ? Number(body.recencyDays) : null;
  const { answer, sources } = await runAsk(question, {
    count,
    recencyDays,
    thinking: Boolean(body?.thinking),
  });
  return ok({ answer, sources });
});
