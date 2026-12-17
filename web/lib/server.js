// server.js — Aides partagées des routes API de l'interface web.
// Le SDK ne doit jamais être importé côté navigateur : tout passe par ces routes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NextResponse } from 'next/server';

/* ---------- Réponses JSON normalisées ---------- */

export function ok(data, init) {
  return NextResponse.json({ ok: true, ...data }, init);
}

export function fail(message, status = 500) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

/** Enveloppe un handler : erreurs SDK/validations converties en JSON propre. */
export function withErrors(handler) {
  return async (request) => {
    try {
      return await handler(request);
    } catch (e) {
      const msg = e?.message || String(e);
      const status = /requis|inconnu|invalide|vide|manquant|non pris en charge/i.test(msg) ? 400 : 500;
      console.error(`[api] ${msg}`);
      return fail(msg, status);
    }
  };
}

/* ---------- Store de sessions web (chat multi-tours) ---------- */

// Mémoire vive : source de vérité de l'instance en cours.
const sessions = new Map();

// Miroir best-effort dans /tmp : permet de retrouver les sessions si
// l'instance redémarre (Vercel) — silencieux si le disque est interdit.
const MIRROR_DIR = path.join(os.tmpdir(), 'zaip-web-sessions');

function sessionFile(id) {
  return path.join(MIRROR_DIR, `${id.replace(/[^\w.-]/g, '_')}.json`);
}

function persistSession(data) {
  try {
    fs.mkdirSync(MIRROR_DIR, { recursive: true });
    fs.writeFileSync(sessionFile(data.id), JSON.stringify(data));
  } catch {
    /* disque non inscriptible : la session reste en mémoire */
  }
}

function restoreSessions() {
  try {
    for (const f of fs.readdirSync(MIRROR_DIR)) {
      if (!f.endsWith('.json')) continue;
      try {
        const data = JSON.parse(fs.readFileSync(path.join(MIRROR_DIR, f), 'utf8'));
        if (data?.id && !sessions.has(data.id)) sessions.set(data.id, data);
      } catch {
        /* fichier corrompu : ignoré */
      }
    }
  } catch {
    /* répertoire absent : rien à restaurer */
  }
}

export function newSessionId() {
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Récupère (ou crée) une session web. */
export function getSession(id, system) {
  if (!id) {
    const data = { id: newSessionId(), created: new Date().toISOString(), system, messages: [] };
    sessions.set(data.id, data);
    persistSession(data);
    return data;
  }
  restoreSessionsIfNeeded();
  const data = sessions.get(id);
  if (!data) throw new Error(`Session inconnue : ${id}`);
  if (system) data.system = system; // prompt système modifiable à la volée
  return data;
}

export function appendTurn(session, prompt, reply) {
  const ts = new Date().toISOString();
  session.messages.push({ role: 'user', content: prompt, ts });
  session.messages.push({ role: 'assistant', content: reply, ts });
  persistSession(session);
}

export function listSessions() {
  restoreSessionsIfNeeded();
  return [...sessions.values()]
    .sort((a, b) => (a.created < b.created ? 1 : -1))
    .map((s) => ({
      id: s.id,
      created: s.created,
      turns: s.messages.length,
      title: (s.messages.find((m) => m.role === 'user')?.content || 'Nouvelle session').slice(0, 60),
    }));
}

export function deleteSession(id) {
  sessions.delete(id);
  try {
    fs.unlinkSync(sessionFile(id));
  } catch {
    /* déjà absent */
  }
  return { id };
}

let restored = false;
function restoreSessionsIfNeeded() {
  if (!restored) {
    restored = true;
    restoreSessions();
  }
}

/* ---------- Divers ---------- */

/** Le SDK est-il utilisable ici (config fichier ou variable d'environnement) ? */
export function sdkConfigured() {
  if (process.env.ZAI_CONFIG_JSON?.trim()) return true;
  for (const p of [
    path.join(process.cwd(), '.z-ai-config'),
    path.join(os.homedir(), '.z-ai-config'),
    '/etc/.z-ai-config',
  ]) {
    try {
      if (fs.existsSync(p)) return true;
    } catch {
      /* ignoré */
    }
  }
  return false;
}

/** Sauvegarde best-effort d'un fichier produit (utile en local, silencieux sur Vercel). */
export function saveArtifact(name, buffer) {
  try {
    const dir = process.env.ZAIP_OUTPUT_DIR || '/home/z/my-project/download';
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, name);
    fs.writeFileSync(file, buffer);
    return file;
  } catch {
    return null;
  }
}
