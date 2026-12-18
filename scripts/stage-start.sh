#!/usr/bin/env bash
# Démarrage du site zai-part sur le runtime ZCode (le stage devient /app).
# Copié à la racine du stage par scripts/assemble-stage.sh.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
export NODE_ENV=production PORT="${PORT:-3000}" HOST=0.0.0.0 HOSTNAME=0.0.0.0
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=768}"
export DATA_DIR="${DATA_DIR:-$PWD/data}"; mkdir -p "$DATA_DIR"; export ZAIP_OUTPUT_DIR="$DATA_DIR"

# ---- Modèle local de repli (aucune clé API requise) ----
# Choix : Qwen2.5-0.5B-Instruct q4f16 — correct en français, ~20 tok/s sur 2
# threads. Le téléchargement (483 Mo) se fait au premier usage par
# transformers.js lui-même, dans DATA_DIR (repris en cas d'interruption).
export ZAIP_LOCAL_MODEL="${ZAIP_LOCAL_MODEL:-onnx-community/Qwen2.5-0.5B-Instruct}"
# Threads d'inférence modérés : borne la mémoire native d'onnxruntime (1 Go).
export ZAIP_ORT_THREADS="${ZAIP_ORT_THREADS:-2}"

# Garde anti-crash mémoire : si le boot précédent est mort pendant le
# chargement du modèle (flag encore présent), on démarre cette fois sans
# modèle local — sinon chaque redémarrage réessayerait et rebouclerait.
# Effacez DATA_DIR/models/local-model-attempt.flag* pour retenter.
FLAG="$DATA_DIR/models/local-model-attempt.flag"
if [ -f "$FLAG" ]; then
  mkdir -p "$DATA_DIR/models"
  echo "$(date -u +%FT%TZ) chargement précédent interrompu (OOM ?) — modèle local désactivé ce boot" \
    >> "$DATA_DIR/models/local-model.log"
  mv -f "$FLAG" "$FLAG.old" 2>/dev/null || rm -f "$FLAG"
  export ZAIP_LOCAL_MODEL_DISABLED=1
fi

exec node web/server.js
