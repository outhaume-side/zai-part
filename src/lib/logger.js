// logger.js — Journalisation à niveaux, silencieuse avec --quiet.
import { config } from './config.js';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 };

let quiet = false;

/** Active le mode silencieux (flag global --quiet du CLI). */
export function setQuiet(q) {
  quiet = Boolean(q);
}

function currentLevel() {
  if (quiet) return 'silent';
  return LEVELS[config.logLevel] !== undefined ? config.logLevel : 'info';
}

function stamp() {
  return new Date().toISOString().slice(11, 19);
}

function emit(level, args) {
  // Les erreurs s'affichent même en mode silencieux : un échec ne doit jamais être muet.
  if (level !== 'error' && LEVELS[level] < LEVELS[currentLevel()]) return;
  const prefix = level === 'info' ? '' : `[${level}] `;
  const stream = level === 'error' ? console.error : console.log;
  stream(`${prefix}${stamp()} ${args.map(String).join(' ')}`);
}

export const logger = {
  debug: (...a) => emit('debug', a),
  info: (...a) => emit('info', a),
  warn: (...a) => emit('warn', a),
  error: (...a) => emit('error', a),
};
