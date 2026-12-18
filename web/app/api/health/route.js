// GET /api/health — diagnostic : l'API répond-elle, le SDK est-il configuré,
// le moteur local est-il disponible ? Déclenche aussi (une seule fois) le
// préchargement du modèle local en arrière-plan, sans bloquer la réponse.
import { localModelStatus, warmupLocalModel } from '../../../lib/local-model.js';
import { ok, sdkConfigured } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const local = localModelStatus();
  if (local.packaged && local.status === 'idle') warmupLocalModel();
  return ok({
    sdkConfigured: sdkConfigured(),
    localModel: local.packaged,
    localModelStatus: local.status,
    version: '2.1.0',
  });
}
