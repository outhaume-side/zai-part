// chat.js — Complétion de chat, mono-question ou conversation multi-tours persistée.
// Les sessions sont des fichiers JSON dans sessions/ : reprise possible entre les invocations du CLI.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { SESSIONS_DIR, ensureDirs } from '../lib/config.js';
import { logger } from '../lib/logger.js';
import { callSdk } from '../lib/client.js';
import { cached } from '../lib/cache.js';

function sessionPath(id) {
  return path.join(SESSIONS_DIR, `${id.replace(/[^\w.-]/g, '_')}.json`);
}

function newSessionId() {
  return `sess-${new Date().toISOString().slice(0, 10)}-${crypto.randomBytes(3).toString('hex')}`;
}

/** Charge une session existante ou en crée une neuve avec son prompt système. */
function loadSession(id, system) {
  ensureDirs(SESSIONS_DIR);
  const file = sessionPath(id);
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (system) data.system = system; // prompt système modifiable à la reprise
    return { data, file };
  } catch {
    return {
      data: { id, created: new Date().toISOString(), system, messages: [] },
      file,
    };
  }
}

/**
 * Pose une question au modèle.
 * @param {string} prompt Question de l'utilisateur.
 * @param {object} opts
 *   - session  : identifiant de session (multi-tours persistant) ; sinon one-shot
 *   - system   : prompt système (rôle "assistant" selon la convention du SDK)
 *   - thinking : active le raisonnement chaîné
 *   - fresh    : ignore le cache même si une réponse y figure
 * @returns {Promise<{reply: string, session: string|null, thinking: string|null, file: string|null}>}
 */
export async function runChat(prompt, opts = {}) {
  const {
    session = null,
    system = 'Tu es un assistant francophone concis et précis.',
    thinking = false,
    fresh = false,
  } = opts;

  let messages;
  let file = null;
  let sessionId = null;
  let sessionData = null;

  if (session) {
    const loaded = loadSession(session, system);
    sessionData = loaded.data;
    sessionId = sessionData.id || session;
    file = loaded.file;
    messages = [
      { role: 'assistant', content: sessionData.system || system },
      ...sessionData.messages,
      { role: 'user', content: prompt, ts: new Date().toISOString() },
    ];
  } else {
    messages = [
      { role: 'assistant', content: system },
      { role: 'user', content: prompt },
    ];
  }

  const cacheKey = { messages, thinking };

  async function compute() {
    return callSdk('chat.completions', async (zai) => {
      const completion = await zai.chat.completions.create({
        messages,
        thinking: { type: thinking ? 'enabled' : 'disabled' },
      });
      const content = completion.choices?.[0]?.message?.content;
      if (!content || !content.trim()) throw new Error('Réponse vide du modèle');
      return {
        reply: content,
        thinking: completion.choices?.[0]?.message?.reasoning_content ?? null,
      };
    }, { retries: 2 });
  }

  // One-shot seulement : une session doit toujours interroger le modèle pour être enregistrée.
  const reply = (session || fresh)
    ? await compute()
    : await cached('chat', cacheKey, compute);

  if (session && sessionData && file) {
    sessionData.system = sessionData.system || system;
    sessionData.messages.push({ role: 'user', content: prompt, ts: new Date().toISOString() });
    sessionData.messages.push({ role: 'assistant', content: reply.reply, ts: new Date().toISOString() });
    fs.writeFileSync(file, JSON.stringify(sessionData, null, 2));
    logger.debug(`session ${sessionId} sauvegardée (${sessionData.messages.length} messages)`);
  }

  return { ...reply, session: sessionId, file };
}

/** Liste les sessions existantes (utilisé par `zaip sessions`). */
export function listSessions() {
  ensureDirs(SESSIONS_DIR);
  return fs.readdirSync(SESSIONS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const d = JSON.parse(fs.readFileSync(path.join(SESSIONS_DIR, f), 'utf8'));
        return { id: d.id || f.replace(/\.json$/, ''), messages: d.messages?.length ?? 0, created: d.created };
      } catch {
        return { id: f.replace(/\.json$/, ''), messages: -1, created: null };
      }
    });
}
