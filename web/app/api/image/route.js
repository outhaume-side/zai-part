// POST /api/image — génération d'image ; l'image est renvoyée en data-URL au navigateur
// (et sauvegardée best-effort dans le répertoire de sortie du toolkit).
// Corps : { prompt, size? }
import { callSdk } from '../../../../src/lib/client.js';
import { IMAGE_SIZES } from '../../../../src/lib/config.js';
import { ok, saveArtifact, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 120;

const VALID = [...IMAGE_SIZES];

/** Détecte le vrai format renvoyé par l'API via les octets magiques. */
function sniffMime(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'image/jpeg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50) return 'image/png';
  return 'image/png';
}

export const POST = withErrors(async (request) => {
  const body = await request.json();
  const prompt = String(body?.prompt || '').trim();
  if (!prompt) throw new Error('Le champ « prompt » est requis.');
  const size = VALID.includes(body?.size) ? body.size : '1024x1024';

  const b64 = await callSdk('images.generations', async (zai) => {
    const res = await zai.images.generations.create({ prompt, size });
    const data = res?.data?.[0]?.base64;
    if (!data) throw new Error('Réponse sans image (data[0].base64 manquant)');
    return data;
  }, { retries: 2 });

  const buffer = Buffer.from(b64, 'base64');
  const mime = sniffMime(buffer);
  const ext = mime === 'image/jpeg' ? 'jpg' : 'png';

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  saveArtifact(`zai-part-web-image-${stamp}.${ext}`, buffer);

  return ok({ dataUrl: `data:${mime};base64,${b64}`, size, bytes: buffer.length });
});
