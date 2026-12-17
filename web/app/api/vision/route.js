// POST /api/vision — analyse d'image (data-URL ou URL http(s)) par le modèle de vision.
// Corps : { image, question }
import { callSdk } from '../../../../src/lib/client.js';
import { ok, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

const SYSTEM = "Tu es un analyste d'images précis ; décris ce qui est réellement visible, sans invention.";

export const POST = withErrors(async (request) => {
  const body = await request.json();
  const image = String(body?.image || '').trim();
  const question = String(body?.question || '').trim() || 'Que voit-on dans cette image ?';
  if (!image) throw new Error('Le champ « image » est requis (data-URL ou URL http(s)).');
  if (!/^data:image\//i.test(image) && !/^https?:\/\//i.test(image)) {
    throw new Error('« image » doit être une data-URL (data:image/…) ou une URL http(s).');
  }

  const answer = await callSdk('vision.createVision', async (zai) => {
    const completion = await zai.chat.completions.createVision({
      messages: [
        { role: 'assistant', content: SYSTEM },
        {
          role: 'user',
          content: [
            { type: 'text', text: question },
            { type: 'image_url', image_url: { url: image } },
          ],
        },
      ],
      thinking: { type: 'disabled' },
    });
    const content = completion.choices?.[0]?.message?.content;
    if (!content?.trim()) throw new Error('Réponse vide du modèle de vision');
    return content;
  }, { retries: 2 });

  return ok({ answer, question });
});
