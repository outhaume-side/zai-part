// image.js — Génération d'image à partir d'un prompt, sauvegardée en PNG.
import fs from 'node:fs';
import path from 'node:path';
import { config, IMAGE_SIZES, resolveOutput } from '../lib/config.js';
import { logger } from '../lib/logger.js';
import { callSdk } from '../lib/client.js';

/**
 * Génère une image et l'écrit sur disque.
 * @param {string} prompt Description de l'image voulue.
 * @param {object} opts { size: '1024x1024', output: nom ou chemin du fichier }
 * @returns {Promise<{file: string, size: string, bytes: number}>}
 */
/**
 * Détecte le vrai format des octets renvoyés par l'API (l'API peut renvoyer
 * du JPEG même pour un prompt demandé en PNG) via les octets magiques.
 */
function sniffExt(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xd8) return 'jpg';
  return 'png';
}

export async function runImage(prompt, opts = {}) {
  const size = IMAGE_SIZES.has(opts.size) ? opts.size : '1024x1024';
  if (opts.size && !IMAGE_SIZES.has(opts.size)) {
    logger.warn(`Taille « ${opts.size} » inconnue : 1024x1024 utilisée. Autorisées : ${[...IMAGE_SIZES].join(', ')}`);
  }

  const b64 = await callSdk('images.generations', async (zai) => {
    const res = await zai.images.generations.create({ prompt, size });
    const data = res?.data?.[0]?.base64;
    if (!data) throw new Error("Réponse sans image (data[0].base64 manquant)");
    return data;
  }, { retries: 2 });

  const buffer = Buffer.from(b64, 'base64');
  const ext = sniffExt(buffer);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = resolveOutput((opts.output || `zai-part-image-${stamp}`).replace(/\.(png|jpe?g)$/i, '') + `.${ext}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buffer);

  return { file, size, bytes: buffer.length };
}
