// GET /api/health — diagnostic : l'API répond-elle et le SDK est-il configuré ?
import { ok, sdkConfigured } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return ok({ sdkConfigured: sdkConfigured(), version: '2.0.0' });
}
