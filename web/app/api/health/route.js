// GET /api/health — diagnostic : l'API répond-elle, le SDK est-il configuré,
// le moteur local est-il disponible, quel est l'espace disque ? Déclenche aussi
// (une seule fois) le préchargement du modèle local en arrière-plan, sans
// bloquer la réponse.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { statfs } from 'node:fs/promises';
import { localModelStatus, warmupLocalModel } from '../../../lib/local-model.js';
import { ok, sdkConfigured } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Espace disque d'un répertoire (Mo) : le runtime partage 512 Mo entre le
// paquet et DATA_DIR — ces chiffres disent ce qui reste pour le modèle local.
async function diskInfo(dir) {
  try {
    await fs.promises.mkdir(dir, { recursive: true });
    const s = await statfs(dir);
    return {
      path: dir,
      totalMo: Math.round((s.blocks * s.bsize) / 1e6),
      libreMo: Math.round((s.bavail * s.bsize) / 1e6),
    };
  } catch (e) {
    return { path: dir, erreur: String(e?.message || e) };
  }
}

export async function GET() {
  const local = localModelStatus();
  if (local.packaged && local.status === 'idle') warmupLocalModel();
  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  const [disqueData, disqueTmp] = await Promise.all([
    diskInfo(dataDir),
    diskInfo(os.tmpdir()),
  ]);
  return ok({
    sdkConfigured: sdkConfigured(),
    localModel: local.packaged,
    localModelStatus: local.status,
    localModelId: local.model,
    localModelDtype: local.dtype,
    localModelError: local.error,
    disque: { dataDir: disqueData, tmp: disqueTmp },
    version: '2.1.1',
  });
}
