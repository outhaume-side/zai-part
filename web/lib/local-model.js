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
import { createRequire } from 'node:module';

// SmolLM2-135M-Instruct int8 (~137 Mo) : le plus gros modèle qui fonctionne et
// tient sur le runtime ZCode (528 Mo de disque PARTAGÉS entre le paquet déployé
// et DATA_DIR — SmolLM2-360M int8 = 365 Mo et Qwen2.5-0.5B int8 = 512 Mo n'y
// rentrent pas ; q4f16 exige des tenseurs float16, refusés par onnxruntime 1.21
// sur Node ≥ 24). Qualité limitée en français : repli de dépannage, pas un
// substitut au SDK. Un modèle plus gros reste possible via ZAIP_LOCAL_MODEL
// (et ZAIP_LOCAL_DTYPE) sur un hébergement au disque plus généreux.
const MODEL_ID = process.env.ZAIP_LOCAL_MODEL || 'HuggingFaceTB/SmolLM2-135M-Instruct';
// q4f16 = le plus compact mais exige des tenseurs float16 (cassé sur Node ≥ 24
// avec onnxruntime 1.21 : Float16Array natif refusé). int8 = activations fp32,
// fonctionne partout, fichier un peu plus gros. Surchargable par env.
const DTYPE = process.env.ZAIP_LOCAL_DTYPE || 'int8';
const MAX_NEW_TOKENS = 320;
const HISTORY_MESSAGES = 16; // tours (user + assistant) conservés comme contexte
// Threads d'inférence modérés : les arena d'onnxruntime croissent avec le nombre
// de threads — sur l'instance 1 Go, 2 threads suffisent pour ~20 tok/s.
const ORT_THREADS = Math.max(1, Number(process.env.ZAIP_ORT_THREADS) || 2);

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
  return { packaged: localModelPackaged(), status, model: MODEL_ID, dtype: DTYPE, error: lastError };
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

/* ---------- Garde anti-crash mémoire ----------
 * Le chargement du modèle peut tuer le conteneur (OOM) si la RAM est
 * insuffisante. On écrit un flag avant le chargement et on l'efface une fois
 * le modèle prêt : si le boot suivant trouve encore le flag, il démarre sans
 * modèle local (start.sh pose ZAIP_LOCAL_MODEL_DISABLED=1) au lieu de
 * reboucler sur un crash. Effacez <cacheDir>/local-model-attempt.flag* pour
 * retenter manuellement.
 */
function attemptFlag() {
  return path.join(cacheDir(), 'local-model-attempt.flag');
}

async function loadTransformers() {
  let mod;
  const pkg = packageDir();
  if (pkg) {
    // Résolution explicite depuis le répertoire du package trouvé : un
    // import() à spécificateur nu dépend de la position du fichier appelant
    // (cassé hors du bundle), alors que ce require CJS marche partout —
    // build Next comme exécution directe.
    mod = createRequire(path.join(pkg, 'package.json'))('@huggingface/transformers');
  } else {
    // Hébergements où le package serait résolvable mais pas détecté plus haut.
    mod = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ '@huggingface/transformers');
  }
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
  if (process.env.ZAIP_LOCAL_MODEL_DISABLED === '1') {
    status = 'unavailable';
    lastError = 'chargement précédent interrompu (mémoire insuffisante ?) — démarrage sans modèle local';
    return Promise.reject(new Error(lastError));
  }
  status = 'loading';
  console.log(`[local-model] chargement de ${MODEL_ID} (${DTYPE})…`);
  try {
    fs.writeFileSync(attemptFlag(), String(Date.now()));
  } catch {
    /* ignoré */
  }
  loadingPromise = (async () => {
    try {
      const mod = await loadTransformers();
      const { AutoTokenizer, AutoModelForCausalLM } = mod;
      [tokenizer, model] = await Promise.all([
        AutoTokenizer.from_pretrained(MODEL_ID),
        AutoModelForCausalLM.from_pretrained(MODEL_ID, {
          dtype: DTYPE,
          device: 'cpu',
          session_options: { intra_op_num_threads: ORT_THREADS, inter_op_num_threads: 1 },
        }),
      ]);
      status = 'ready';
      lastError = null;
      try {
        fs.rmSync(attemptFlag(), { force: true });
      } catch {
        /* ignoré */
      }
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
  });
  const inputs = tok(prompt, { add_special_tokens: false });
  const inLen = inputs.input_ids.dims.at(-1);
  const out = await mod.generate({
    ...inputs,
    max_new_tokens: Math.max(16, Math.min(256, maxNewTokens ?? MAX_NEW_TOKENS)),
    do_sample: false,
  });
  const seq = typeof out.tolist === 'function' ? out.tolist()[0] : Array.from(out.data ?? []);
  const raw = tok.decode(seq.slice(inLen), { skip_special_tokens: true });
  return stripThinking(raw);
}
