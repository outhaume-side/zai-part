#!/usr/bin/env bash
# Démarrage du site zai-part sur le runtime ZCode (le stage devient /app).
# Copié à la racine du stage par scripts/assemble-stage.sh.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
export NODE_ENV=production PORT="${PORT:-3000}" HOST=0.0.0.0 HOSTNAME=0.0.0.0
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=768}"
export DATA_DIR="${DATA_DIR:-$PWD/data}"; mkdir -p "$DATA_DIR"; export ZAIP_OUTPUT_DIR="$DATA_DIR"

# ---- Modèle local de repli (aucune clé API requise) ----
# Contraintes du runtime : 512 Mo de disque PARTAGÉS entre le paquet (~124 Mo)
# et DATA_DIR ; Node 24 + onnxruntime 1.21 refusent les tenseurs float16 natifs.
# Choix par défaut : SmolLM2-135M-Instruct int8 (137 Mo) — le plus gros qui
# fonctionne et tient sur ce runtime (SmolLM2-360M int8 = 365 Mo et Qwen2.5-0.5B
# int8 = 512 Mo ne rentrent pas dans DATA_DIR ; q4f16 exige float16, cassé).
# Surchargeables : ZAIP_LOCAL_MODEL, ZAIP_LOCAL_DTYPE (et ZAIP_MODEL_DIR pour
# déplacer le cache, ex. vers /tmp si l'espace s'y prête).
export ZAIP_LOCAL_MODEL="${ZAIP_LOCAL_MODEL:-HuggingFaceTB/SmolLM2-135M-Instruct}"
export ZAIP_LOCAL_DTYPE="${ZAIP_LOCAL_DTYPE:-int8}"
# Threads d'inférence modérés : borne la mémoire native d'onnxruntime (1 Go).
export ZAIP_ORT_THREADS="${ZAIP_ORT_THREADS:-2}"

# Purge du cache de l'ancien modèle Qwen2.5-0.5B : son téléchargement partiel a
# saturé le disque (ENOSPC). Idempotent, ne touche pas au modèle courant.
rm -rf "$DATA_DIR/models/onnx-community"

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
