// video.js — Génération de vidéo : tâche asynchrone créée puis interrogée jusqu'à SUCCESS.
import fs from 'node:fs';
import path from 'node:path';
import { resolveOutput } from '../lib/config.js';
import { logger } from '../lib/logger.js';
import { callSdk } from '../lib/client.js';

const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 60; // 5 minutes max

/**
 * Génère une vidéo à partir d'un prompt (ou d'une image de départ).
 * @param {object} opts { prompt, imageUrl, quality ('speed'|'quality'), duration (5|10),
 *                         size, fps (30|60), audio (bool), download (bool) }
 * @returns {Promise<{taskId: string, status: string, url: string|null, file: string|null}>}
 */
export async function runVideo(opts = {}) {
  if (!opts.prompt && !opts.imageUrl) {
    throw new Error('Vidéo : il faut un --prompt et/ou une --image-url.');
  }

  const task = await callSdk('video.generations', async (zai) => {
    const params = {
      quality: opts.quality === 'quality' ? 'quality' : 'speed',
      with_audio: Boolean(opts.audio),
      size: opts.size || '1920x1080',
      fps: opts.fps === 60 ? 60 : 30,
      duration: opts.duration === 10 ? 10 : 5,
    };
    if (opts.prompt) params.prompt = opts.prompt;
    if (opts.imageUrl) params.image_url = opts.imageUrl;
    return zai.video.generations.create(params);
  });

  if (!task?.id) throw new Error('Création de tâche vidéo sans identifiant');
  logger.info(`Tâche vidéo créée : ${task.id} (statut ${task.task_status})`);

  let result = { task_status: task.task_status };
  for (let poll = 0; poll < MAX_POLLS; poll++) {
    result = await callSdk('async.result', async (zai) => zai.async.result.query(task.id));
    if (result.task_status !== 'PROCESSING') break;
    logger.info(`Traitement en cours… (${poll + 1}/${MAX_POLLS})`);
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
  }

  if (result.task_status !== 'SUCCESS') {
    return { taskId: task.id, status: result.task_status || 'INCONNU', url: null, file: null };
  }

  const url = result.video_result?.[0]?.url || result.video_url || result.url || result.video || null;
  let file = null;
  if (url && opts.download) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    file = resolveOutput(opts.output || `zai-part-video-${stamp}.mp4`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Téléchargement de la vidéo impossible (HTTP ${res.status})`);
    fs.writeFileSync(file, Buffer.from(new Uint8Array(await res.arrayBuffer())));
  }

  return { taskId: task.id, status: 'SUCCESS', url, file };
}
