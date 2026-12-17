// tts.js — Synthèse vocale : texte -> fichier audio (wav ou pcm).
import fs from 'node:fs';
import path from 'node:path';
import { config, TTS_FORMATS, TTS_DEFAULT_VOICE, resolveOutput } from '../lib/config.js';
import { logger } from '../lib/logger.js';
import { callSdk } from '../lib/client.js';

/**
 * Convertit du texte en parole et sauvegarde l'audio.
 * @param {string} text Texte à vocaliser (tronqué au-delà de ~1000 caractères).
 * @param {object} opts { voice, speed (0.5–2.0), format ('wav'|'pcm'), output }
 * @returns {Promise<{file: string, bytes: number, voice: string}>}
 */
export async function runTts(text, opts = {}) {
  const voice = opts.voice || TTS_DEFAULT_VOICE;
  const format = TTS_FORMATS.has(opts.format) ? opts.format : 'wav';
  const speed = Math.min(2, Math.max(0.5, opts.speed ?? 1.0));

  if (text.length > 1000) {
    logger.warn(`Texte long (${text.length} caractères) : tronqué à 1000 pour la synthèse.`);
    text = text.slice(0, 1000);
  }

  const buffer = await callSdk('audio.tts', async (zai) => {
    const response = await zai.audio.tts.create({
      input: text,
      voice,
      speed,
      response_format: format,
      stream: false,
    });
    const audio = Buffer.from(new Uint8Array(await response.arrayBuffer()));
    if (audio.length === 0) throw new Error('Flux audio vide renvoyé par le TTS');
    return audio;
  }, { retries: 2 });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const file = resolveOutput(opts.output || `zai-part-tts-${stamp}.${format}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buffer);

  return { file, bytes: buffer.length, voice };
}
