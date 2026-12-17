// vision.js — Analyse d'image (ou vidéo, PDF) par le modèle de vision.
// Accepte une URL http(s) ou un fichier local (converti en data-URL base64).
import fs from 'node:fs';
import { callSdk } from '../lib/client.js';

const MIME_BY_EXT = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp',
};

function toImageUrl(ref) {
  if (/^https?:\/\//i.test(ref)) return ref;
  const abs = fs.realpathSync(ref);
  const ext = abs.slice(abs.lastIndexOf('.')).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) throw new Error(`Type de fichier non pris en charge pour la vision : ${ext}`);
  return `data:${mime};base64,${fs.readFileSync(abs).toString('base64')}`;
}

/**
 * Pose une question sur un média visuel.
 * @param {string} ref URL ou chemin local de l'image.
 * @param {string} question Question d'analyse.
 * @param {object} opts { system, thinking }
 * @returns {Promise<string>} Réponse textuelle du modèle de vision.
 */
export async function runVision(ref, question, opts = {}) {
  const system = opts.system || "Tu es un analyste d'images précis ; décris ce qui est réellement visible, sans invention.";
  const url = toImageUrl(ref);

  return callSdk('vision.createVision', async (zai) => {
    const completion = await zai.chat.completions.createVision({
      messages: [
        { role: 'assistant', content: system },
        {
          role: 'user',
          content: [
            { type: 'text', text: question },
            { type: 'image_url', image_url: { url } },
          ],
        },
      ],
      thinking: { type: opts.thinking ? 'enabled' : 'disabled' },
    });
    const content = completion.choices?.[0]?.message?.content;
    if (!content?.trim()) throw new Error('Réponse vide du modèle de vision');
    return content;
  }, { retries: 2 });
}
