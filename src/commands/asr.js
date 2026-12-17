// asr.js — Reconnaissance vocale : fichier audio -> texte.
import fs from 'node:fs';
import { callSdk } from '../lib/client.js';

/**
 * Transcrit un fichier audio.
 * @param {string} audioPath Chemin du fichier (wav, mp3, ...).
 * @returns {Promise<{text: string, bytes: number}>}
 */
export async function runAsr(audioPath) {
  const buffer = fs.readFileSync(audioPath);
  if (buffer.length === 0) throw new Error(`Fichier audio vide : ${audioPath}`);

  const text = await callSdk('audio.asr', async (zai) => {
    const res = await zai.audio.asr.create({ file_base64: buffer.toString('base64') });
    if (!res?.text) throw new Error("Réponse ASR sans champ 'text'");
    return res.text;
  }, { retries: 2 });

  return { text, bytes: buffer.length };
}
