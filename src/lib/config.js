// config.js — Chargement de la configuration et constantes partagées.
// Priorité : variables d'environnement ZAIP_* > fichier .env du projet > défauts.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Racine du projet zai-part (deux niveaux au-dessus de src/lib). */
export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

/** Répertoire par défaut des fichiers produits pour l'utilisateur. */
export const DEFAULT_OUTPUT_DIR = '/home/z/my-project/download';

/** Répertoire des sessions de chat persistées. */
export const SESSIONS_DIR = path.join(PROJECT_ROOT, 'sessions');

/** Répertoire du cache de réponses. */
export const CACHE_DIR = path.join(PROJECT_ROOT, '.cache');

/** Lecture simple d'un fichier .env (clé=valeur), sans écraser l'environnement. */
function loadDotEnv(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split('\n')) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !(m[1] in process.env)) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
      }
    }
  } catch {
    /* fichier .env absent : on garde les défauts */
  }
}

loadDotEnv(path.join(PROJECT_ROOT, '.env'));

function intEnv(name, fallback) {
  const v = Number.parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) ? v : fallback;
}

export const config = {
  outputDir: process.env.ZAIP_OUTPUT_DIR || DEFAULT_OUTPUT_DIR,
  logLevel: (process.env.ZAIP_LOG_LEVEL || 'info').toLowerCase(),
  cacheTtl: intEnv('ZAIP_CACHE_TTL', 3600),
  timeoutMs: intEnv('ZAIP_TIMEOUT_MS', 120000),
  maxRetries: intEnv('ZAIP_MAX_RETRIES', 3),
};

/** Formats de sortie TTS acceptés par l'API. */
export const TTS_FORMATS = new Set(['wav', 'pcm']);

/** Voix TTS par défaut. */
export const TTS_DEFAULT_VOICE = 'tongtong';

/** Tailles d'image acceptées par l'API. */
export const IMAGE_SIZES = new Set([
  '1024x1024', '768x1344', '864x1152', '1344x768', '1152x864', '1440x720', '720x1440',
]);

/** S'assure que les répertoires de travail existent. */
export function ensureDirs(...dirs) {
  for (const d of dirs) fs.mkdirSync(d, { recursive: true });
}

/** Résout un chemin de sortie : absolu tel quel, sinon relatif au répertoire de sortie. */
export function resolveOutput(name) {
  ensureDirs(config.outputDir);
  return path.isAbsolute(name) ? name : path.join(config.outputDir, name);
}
