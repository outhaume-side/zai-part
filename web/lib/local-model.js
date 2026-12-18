// local-model.js — Repli IA 100 % local : petit modèle de langage ONNX exécuté
// sur le serveur, sans clé API ni service distant (le modèle est téléchargé une
// seule fois depuis le Hub Hugging Face puis servi depuis le cache disque).
// Utilisé par /api/chat quand le SDK Z.ai n'est pas configuré (ZAI_CONFIG_JSON).
//
// Le package `@huggingface/transformers` n'est PAS une dépendance du projet :
// il est installé uniquement sur l'hébergement auto-géré (le bundle Vercel
// reste en « mode API » et léger). Il est chargé dynamiquement ici : s'il est
// absent, le mode local est simplement indisponible et le mode API s'applique.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const MODEL_ID = process.env.ZAIP_LOCAL_MODEL || 'onnx-community/Qwen3-0.6B-ONNX';
const DTYPE = 'q4f16';
const MAX_NEW_TOKENS = 320;
const HISTORY_MESSAGES = 16; // tours (user + assistant) conservés comme contexte

let status = 'idle'; // idle | loading | ready | unavailable
let lastError = null;
let loadingPromise = null;
let tokenizer = null;
let model = null;

/* ---------- Détection du package (sans import : reste léger) ---------- */

function packageDir() {
  let dir = process.cwd();
  for (let i = 0; i < 6; i += 1) {
    const candidate = path.join(dir, 'node_modules', '@huggingface', 'transformers');
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* ignoré */
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/** Le moteur local est-il installé sur cet hébergement ? */
export function localModelPackaged() {
  return packageDir() !== null;
}

/** État courant du moteur local, pour /api/health et l'interface. */
export function localModelStatus() {
  return { packaged: localModelPackaged(), status, model: MODEL_ID, error: lastError };
}

/* ---------- Cache du modèle (téléchargé au premier usage) ---------- */

function cacheDir() {
  const base = process.env.ZAIP_MODEL_DIR
    || (process.env.DATA_DIR ? path.join(process.env.DATA_DIR, 'models') : null)
    || path.join(os.tmpdir(), 'zaip-models');
  try {
    fs.mkdirSync(base, { recursive: true });
  } catch {
    /* disque non inscriptible : le chargement échouera proprement */
  }
  return base;
}

async function loadTransformers() {
  // Import invisible pour le bundler (résolu par Node à l'exécution uniquement) :
  // ainsi le build Vercel passe même sans le package installé.
  const mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ '@huggingface/transformers');
  mod.env.cacheDir = cacheDir();
  mod.env.allowLocalModels = false;
  mod.env.allowRemoteModels = true;
  return mod;
}

/* ---------- Chargement (singleton : une fois par instance de serveur) ---------- */

function ensureLoaded() {
  if (status === 'ready') return Promise.resolve({ tokenizer, model });
  if (loadingPromise) return loadingPromise;
  if (!localModelPackaged()) {
    status = 'unavailable';
    lastError = 'package @huggingface/transformers absent de cet hébergement';
    return Promise.reject(new Error(lastError));
  }
  status = 'loading';
  console.log(`[local-model] chargement de ${MODEL_ID} (${DTYPE})…`);
  loadingPromise = (async () => {
    try {
      const mod = await loadTransformers();
      const { AutoTokenizer, AutoModelForCausalLM } = mod;
      [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(MODEL_ID),
        AutoModelForCausalLM.from_pretrained(MODEL_ID, { dtype: DTYPE, device: 'cpu' }),
      ]);
      status = 'ready';
      lastError = null;
      console.log(`[local-model] prêt : ${MODEL_ID} (${DTYPE})`);
      return { tokenizer, model };
    } catch (e) {
      status = 'unavailable';
      lastError = String(e?.message || e);
      loadingPromise = null; // une nouvelle tentative restera possible au prochain appel
      console.error(`[local-model] échec du chargement : ${lastError}`);
      throw e;
    }
  })();
  return loadingPromise;
}

/** Précharge le modèle en arrière-plan (déclenché par /api/health, sans bloquer). */
export function warmupLocalModel() {
  ensureLoaded().catch(() => {
    /* l'échec est déjà journalisé et reflété dans localModelStatus() */
  });
}

/* ---------- Génération ---------- */

function stripThinking(text) {
  // Sécurité : si un bloc <think> s'est glissé dans la sortie, on l'isole.
  const m = text.match(/<think>([\s\S]*?)<\/think>\s*/);
  if (m) return { reply: text.slice(m.index + m[0].length).trim(), thinking: m[1].trim() || null };
  return { reply: text.trim(), thinking: null };
}

/**
 * Répond à une conversation complète [{ role, content }] avec le modèle local.
 * Retourne { reply, thinking } — ou lève une erreur descriptive.
 */
export async function localChat(messages, { maxNewTokens } = {}) {
  const { tokenizer: tok, model: mod } = await ensureLoaded();
  const recent = messages.slice(-HISTORY_MESSAGES);
  const prompt = tok.apply_chat_template(recent, {
    tokenize: false,
    add_generation_prompt: true,
    enable_thinking: false, // le template insère un bloc <think> vide : réponse directe
  });
  const inputs = tok(prompt, { add_special_tokens: false });
  const inLen = inputs.input_ids.dims.at(-1);
  const out = await mod.generate({
    ...inputs,
    max_new_tokens: maxNewTokens ?? MAX_NEW_TOKENS,
    do_sample: false,
  });
  const seq = typeof out.tolist === 'function' ? out.tolist()[0] : Array.from(out.data ?? []);
  const raw = tok.decode(seq.slice(inLen), { skip_special_tokens: true });
  return stripThinking(raw);
}
