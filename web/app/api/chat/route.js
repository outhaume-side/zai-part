// POST /api/chat — complétion de chat, multi-tours si `sessionId` est fourni.
// Corps : { prompt, sessionId?, system?, thinking? }
import { callSdk } from '../../../../src/lib/client.js';
import { appendTurn, getSession, ok, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = withErrors(async (request) => {
  const body = await request.json();
  const prompt = String(body?.prompt || '').trim();
  if (!prompt) throw new Error('Le champ « prompt » est requis.');
  const system = String(body?.system || 'Tu es un assistant francophone concis et précis.');
  const thinking = Boolean(body?.thinking);

  const session = getSession(body?.sessionId || null, system);
  const messages = [
    { role: 'assistant', content: session.system || system },
    ...session.messages,
    { role: 'user', content: prompt },
  ];

  const { reply, thinkingTrace } = await callSdk('chat.completions', async (zai) => {
    const completion = await zai.chat.completions.create({
      messages,
      thinking: { type: thinking ? 'enabled' : 'disabled' },
    });
    const content = completion.choices?.[0]?.message?.content;
    if (!content || !content.trim()) throw new Error('Réponse vide du modèle');
    return {
      reply: content,
      thinkingTrace: completion.choices?.[0]?.message?.reasoning_content ?? null,
    };
  }, { retries: 2 });

  appendTurn(session, prompt, reply);

  return ok({
    reply,
    thinking: thinkingTrace,
    sessionId: session.id,
    turns: session.messages.length,
  });
});
