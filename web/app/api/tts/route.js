// POST /api/tts — synthèse vocale : renvoie l'audio (wav) en binaire au navigateur.
// Corps : { text, voice?, speed?, format? }
import { callSdk } from '../../../../src/lib/client.js';
import { TTS_DEFAULT_VOICE, TTS_FORMATS } from '../../../../src/lib/config.js';
import { saveArtifact, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

export const POST = withErrors(async (request) => {
  const body = await request.json();
  let text = String(body?.text || '').trim();
  if (!text) throw new Error('Le champ « text » est requis.');
  if (text.length > 1000) text = text.slice(0, 1000); // garde-fou du toolkit

  const voice = String(body?.voice || '').trim() || TTS_DEFAULT_VOICE;
  const format = TTS_FORMATS.has(body?.format) ? body.format : 'wav';
  const speed = Math.min(2, Math.max(0.5, Number(body?.speed) || 1.0));

  const audio = await callSdk('audio.tts', async (zai) => {
    const response = await zai.audio.tts.create({
      input: text,
      voice,
      speed,
      response_format: format,
      stream: false,
    });
    const buffer = Buffer.from(new Uint8Array(await response.arrayBuffer()));
    if (buffer.length === 0) throw new Error('Flux audio vide renvoyé par le TTS');
    return buffer;
  }, { retries: 2 });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  saveArtifact(`zai-part-web-tts-${stamp}.${format}`, audio);

  return new Response(audio, {
    status: 200,
    headers: {
      'Content-Type': format === 'wav' ? 'audio/wav' : 'application/octet-stream',
      'Content-Length': String(audio.length),
      'X-Voice': voice,
      'Cache-Control': 'no-store',
    },
  });
});
