// GET    /api/sessions        — liste des sessions web (id, titre, tours, création).
// GET    /api/sessions?id=…   — détail d'une session (messages, prompt système).
// DELETE /api/sessions?id=…   — supprime une session.
import { deleteSession, getSession, listSessions, ok, withErrors } from '../../../lib/server.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = withErrors(async (request) => {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) return ok({ sessions: listSessions() });
  const session = getSession(id);
  return ok({
    session: {
      id: session.id,
      created: session.created,
      system: session.system,
      messages: session.messages,
    },
  });
});

export const DELETE = withErrors(async (request) => {
  const id = new URL(request.url).searchParams.get('id');
  if (!id) throw new Error('Le paramètre « id » est requis.');
  return ok(deleteSession(id));
});
