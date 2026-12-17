// POST /api/asr — reconnaissance vocale : audio envoyé en multipart (champ « file »).
import { callSdk } from '../../../../src/lib/client.js';
import { ok, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = withErrors(async (request) => {
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof file === 'string') throw new Error('Fichier audio manquant (champ « file »).');
  const buffer = Buffer.from(new Uint8Array(await file.arrayBuffer()));
  if (buffer.length === 0) throw new Error('Fichier audio vide.');
  if (buffer.length > 25 * 1024 * 1024) throw new Error('Fichier audio trop volumineux (max 25 Mo).');

  const text = await callSdk('audio.asr', async (zai) => {
    const res = await zai.audio.asr.create({ file_base64: buffer.toString('base64') });
    if (!res?.text) throw new Error("Réponse ASR sans champ 'text'");
    return res.text;
  }, { retries: 2 });

  return ok({ text, bytes: buffer.length, filename: file.name || 'audio' });
});
