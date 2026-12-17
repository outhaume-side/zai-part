#!/usr/bin/env node
// cli.js — Point d'entrée unique du toolkit zai-part.
// Usage : zaip <commande> [arguments] [options]  (voir `zaip help`)
import process from 'node:process';
import { config } from './lib/config.js';
import { logger, setQuiet } from './lib/logger.js';
import { disableCache } from './lib/cache.js';
import { runChat, listSessions } from './commands/chat.js';
import { runSearch, formatResults } from './commands/search.js';
import { runAsk } from './commands/ask.js';
import { runVision } from './commands/vision.js';
import { runImage } from './commands/image.js';
import { runTts } from './commands/tts.js';
import { runAsr } from './commands/asr.js';
import { runVideo } from './commands/video.js';

/* ---------- Analyse des arguments (sans dépendance externe) ---------- */

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  const aliases = {
    s: 'session', sys: 'system', o: 'output', c: 'count', n: 'count',
    v: 'voice', f: 'format', q: 'quiet', h: 'help', i: 'image',
  };
  const BOOLEAN_FLAGS = new Set(['thinking', 'json', 'quiet', 'no-cache', 'help', 'fresh', 'audio', 'download']);

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') { positionals.push(...argv.slice(i + 1)); break; }
    if (a.startsWith('--')) {
      const [name, inlineValue] = a.slice(2).split('=', 2);
      if (BOOLEAN_FLAGS.has(name)) flags[name] = true;
      else if (inlineValue !== undefined) flags[name] = inlineValue;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[name] = argv[++i];
      else flags[name] = true;
    } else if (a.startsWith('-') && a.length > 1) {
      const name = aliases[a.slice(1)] || a.slice(1);
      if (BOOLEAN_FLAGS.has(name)) flags[name] = true;
      else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) flags[name] = argv[++i];
      else flags[name] = true;
    } else {
      positionals.push(a);
    }
  }
  return { positionals, flags };
}

/* ---------- Aide ---------- */

const HELP = `zaip — toolkit IA sur z-ai-web-dev-sdk (v2)

Usage : zaip <commande> [arguments] [options]

Commandes :
  chat <question>            Question ou conversation multi-tours persistée
        -s, --session <id>   Reprend/ouvre une session (sauvegardée dans sessions/)
        --system <texte>     Prompt système (rôle de l'assistant)
        --thinking           Active le raisonnement chaîné
        --fresh              Ignore le cache pour cette question
  ask <question>             Assistant de recherche : web puis synthèse sourcée [n]
        -c, --count <N>      Nombre de résultats (défaut 8)
        --recency <jours>    Fraîcheur maximale des sources
  search <requête>           Recherche web brute (titre, URL, extrait)
        -c, --count <N>      Nombre de résultats (défaut 8)
        --recency <jours>    Fraîcheur maximale des résultats
  vision <image> <question>  Analyse une image (URL ou fichier local)
  image <prompt>             Génère une image PNG dans ${config.outputDir}
        --size <WxH>         1024x1024 (défaut) | 768x1344 | 864x1152 | 1344x768 | 1152x864 | 1440x720 | 720x1440
        -o, --output <nom>   Nom du fichier de sortie
  tts <texte>                Synthèse vocale (fichier .wav)
        --voice <nom>        Voix (défaut : tongtong)
        --speed <0.5–2>      Vitesse de lecture
        -o, --output <nom>   Nom du fichier audio
  asr <audio>                Transcrit un fichier audio en texte
  video                      Génère une vidéo (tâche asynchrone, attend le résultat)
        --prompt <texte>     Description de la scène
        --image-url <url>    Image de départ (optionnelle)
        --quality <mode>     speed (défaut) | quality
        --duration <5|10>    Durée en secondes
        --download           Télécharge aussi la vidéo générée
  sessions                   Liste les sessions de chat enregistrées
  config                     Affiche la configuration effective

Options globales :
  --json        Sortie en JSON (pour scripts)
  --no-cache    Désactive le cache de réponses
  --quiet       Silence les logs d'information
  -h, --help    Cette aide

Exemples :
  zaip chat "Explique la photosynthèse en 3 phrases"
  zaip chat "Et pour les algues ?" -s bio
  zaip ask "Quelles sont les dernières évolutions de GLM ?" --recency 30
  zaip vision photo.jpg "Que contient cette image ?"
  zaip image "Un renard astronaute, aquarelle" --size 1152x864
  zaip tts "Bonjour, ceci est un test du toolkit zai-part."
`;

/* ---------- Commandes ---------- */

const COMMANDS = {
  chat: async (pos, flags) => {
    const prompt = pos.join(' ');
    if (!prompt) throw new Error('Usage : zaip chat "<question>" [-s <session>]');
    const res = await runChat(prompt, {
      session: flags.session || null,
      system: flags.system || undefined,
      thinking: Boolean(flags.thinking),
      fresh: Boolean(flags.fresh),
    });
    if (flags.thinking && res.thinking) console.log(`— raisonnement —\n${res.thinking}\n— réponse —`);
    console.log(res.reply);
    if (res.session && !flags.quiet) logger.info(`Session « ${res.session} » mise à jour (${res.file})`);
    return { reply: res.reply, session: res.session };
  },

  ask: async (pos, flags) => {
    const question = pos.join(' ');
    if (!question) throw new Error('Usage : zaip ask "<question>"');
    const res = await runAsk(question, {
      count: Number(flags.count) || undefined,
      recencyDays: Number(flags.recency) || undefined,
      thinking: Boolean(flags.thinking),
    });
    console.log(res.answer);
    if (flags.json) return res;
    return { answer: res.answer, sources: res.sources };
  },

  search: async (pos, flags) => {
    const query = pos.join(' ');
    if (!query) throw new Error('Usage : zaip search "<requête>"');
    const results = await runSearch(query, {
      count: Number(flags.count) || undefined,
      recencyDays: Number(flags.recency) || undefined,
    });
    if (results.length === 0) { console.log('Aucun résultat.'); return { results }; }
    console.log(`${results.length} résultat(s) pour « ${query} » :\n\n${formatResults(results)}`);
    return { results };
  },

  vision: async (pos, flags) => {
    const [ref, ...rest] = pos;
    if (!ref || rest.length === 0) throw new Error('Usage : zaip vision <image> "<question>"');
    const answer = await runVision(ref, rest.join(' '), {
      system: flags.system || undefined,
      thinking: Boolean(flags.thinking),
    });
    console.log(answer);
    return { answer };
  },

  image: async (pos, flags) => {
    const prompt = pos.join(' ');
    if (!prompt) throw new Error('Usage : zaip image "<prompt>" [--size 1024x1024]');
    const res = await runImage(prompt, { size: flags.size, output: flags.output });
    logger.info(`Image enregistrée : ${res.file} (${Math.round(res.bytes / 1024)} Ko, ${res.size})`);
    return res;
  },

  tts: async (pos, flags) => {
    const text = pos.join(' ');
    if (!text) throw new Error('Usage : zaip tts "<texte>" [--voice tongtong] [--speed 1]');
    const res = await runTts(text, {
      voice: flags.voice, speed: Number(flags.speed) || undefined,
      format: flags.format, output: flags.output,
    });
    logger.info(`Audio enregistré : ${res.file} (${Math.round(res.bytes / 1024)} Ko, voix ${res.voice})`);
    return res;
  },

  asr: async (pos) => {
    const file = pos[0];
    if (!file) throw new Error('Usage : zaip asr <fichier-audio>');
    const res = await runAsr(file);
    console.log(res.text);
    return res;
  },

  video: async (pos, flags) => {
    const res = await runVideo({
      prompt: flags.prompt || undefined,
      imageUrl: flags['image-url'] || undefined,
      quality: flags.quality, duration: Number(flags.duration) || undefined,
      size: flags.size, fps: Number(flags.fps) || undefined,
      audio: Boolean(flags.audio), download: Boolean(flags.download),
      output: flags.output,
    });
    logger.info(`Statut : ${res.status}`);
    if (res.url) logger.info(`Vidéo : ${res.url}`);
    if (res.file) logger.info(`Fichier : ${res.file}`);
    return res;
  },

  sessions: async () => {
    const list = listSessions();
    if (list.length === 0) { console.log('Aucune session enregistrée.'); return { sessions: [] }; }
    for (const s of list) console.log(`  ${s.id}  —  ${s.messages} message(s)  —  créée ${s.created || '?'}`);
    return { sessions: list };
  },

  config: async () => {
    console.log(JSON.stringify(config, null, 2));
    return config;
  },

  help: async () => {
    console.log(HELP);
  },
};

/* ---------- Orchestration ---------- */

async function main() {
  const { positionals, flags } = parseArgs(process.argv.slice(2));
  if (flags.quiet) setQuiet(true);
  if (flags['no-cache']) disableCache();
  if (flags.help || positionals.length === 0) {
    console.log(HELP);
    process.exit(positionals.length === 0 && !flags.help ? 1 : 0);
  }

  const [name, ...rest] = positionals;
  const command = COMMANDS[name];
  if (!command) {
    console.error(`Commande inconnue : « ${name} ». Voir : zaip help`);
    process.exit(1);
  }

  try {
    const result = await command(rest, flags);
    if (flags.json) console.log(JSON.stringify({ ok: true, command: name, result }, null, 2));
  } catch (err) {
    if (flags.json) console.error(JSON.stringify({ ok: false, command: name, error: err.message }, null, 2));
    else logger.error(`${name} : ${err.message}`);
    process.exit(1);
  }
}

main();
