// POST /api/video — génération vidéo asynchrone.
//   action=create : crée la tâche et renvoie son identifiant.
//   action=status : interroge la tâche (le client sonde toutes les ~5 s).
// Corps : { action, prompt?, imageUrl?, quality?, duration?, withAudio?, size?, fps?, taskId? }
import { callSdk } from '../../../../src/lib/client.js';
import { ok, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const maxDuration = 60;

export const POST = withErrors(async (request) => {
  const body = await request.json();

  if (body?.action === 'status') {
    const taskId = String(body?.taskId || '').trim();
    if (!taskId) throw new Error('Le champ « taskId » est requis pour action=status.');
    const result = await callSdk('async.result', (zai) => zai.async.result.query(taskId));
    const url = result?.video_result?.[0]?.url || result?.video_url || result?.url || result?.video || null;
    return ok({ taskId, status: result?.task_status || 'INCONNU', url });
  }

  // action = create
  const prompt = String(body?.prompt || '').trim();
  const imageUrl = String(body?.imageUrl || '').trim();
  if (!prompt && !imageUrl) {
    throw new Error('Vidéo : il faut un « prompt » et/ou une « imageUrl ».');
  }
  const params = {
    quality: body?.quality === 'quality' ? 'quality' : 'speed',
    with_audio: Boolean(body?.withAudio),
    size: String(body?.size || '1920x1080'),
    fps: Number(body?.fps) === 60 ? 60 : 30,
    duration: Number(body?.duration) === 10 ? 10 : 5,
  };
  if (prompt) params.prompt = prompt;
  if (imageUrl) params.image_url = imageUrl;

  const task = await callSdk('video.generations', (zai) => zai.video.generations.create(params));
  if (!task?.id) throw new Error('Création de tâche vidéo sans identifiant');
  return ok({ taskId: task.id, status: task.task_status || 'SUBMITTED' });
});
