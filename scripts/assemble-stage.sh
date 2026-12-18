#!/usr/bin/env bash
# Assemble le stage de déploiement ZCode (.zcode-site/stage) à partir du build
# autonome de web/. Ce script ne touche ni git ni Vercel :
#   - aucun poids de modèle dans le paquet : transformers.js les télécharge au
#     premier usage dans DATA_DIR (voir web/lib/local-model.js) ;
#   - @huggingface/transformers est installé UNIQUEMENT dans le stage, jamais
#     dans web/package.json → le bundle Vercel reste inchangé (mode API pur).
# Prérequis : npm run build --workspace=web (déjà exécuté).
set -euo pipefail
cd "$(dirname "$0")/.."

STAGE=".zcode-site/stage"
SCRATCH=".zcode-site/deps"

if [ ! -f web/.next/standalone/web/server.js ]; then
  echo "ERREUR : build absent. Lancez d'abord : npm run build --workspace=web" >&2
  exit 1
fi

rm -rf "$STAGE"
mkdir -p "$STAGE"

# Build autonome : server.js, node_modules tracés par Next et code partagé (../src).
cp -r web/.next/standalone/. "$STAGE/"
cp -r web/.next/static "$STAGE/web/.next/static"
if [ -d web/public ]; then cp -r web/public "$STAGE/public"; fi

# ---- Dépendance d'inférence locale (uniquement dans le stage) ----
# Installation dans un répertoire scratch puis copie des paquets dans le
# node_modules du build autonome (évite que npm ne réconcilie/nettoie les
# paquets tracés par Next). Binaires linux x86-64 : le sandbox et le runtime
# ZCode partagent la même plateforme.
rm -rf "$SCRATCH"
mkdir -p "$SCRATCH"
printf '{\n  "name": "zaip-stage-deps",\n  "private": true,\n  "dependencies": {\n    "@huggingface/transformers": "^3.8.1"\n  }\n}\n' > "$SCRATCH/package.json"
(cd "$SCRATCH" && npm install --omit=dev --no-audit --no-fund --loglevel=error)
mkdir -p "$STAGE/node_modules"
cp -R "$SCRATCH/node_modules/." "$STAGE/node_modules/"

# Élagage pour respecter les limites du runtime ZCode (paquet ≤ 200 Mo,
# décompressé ≤ 400 Mo) : le site ne fait que de l'inférence de texte CPU
# sur linux x86-64, donc on retire les plateformes étrangères, les
# accélérateurs GPU et les backends Web. NB : selon la version d'onnxruntime,
# les binaires vivent dans bin/napi-v3 (≤ 1.21) ou bin/napi-v6 (≥ 1.30) —
# on élague les deux ; onnxruntime-web n'est plus embarqué depuis 1.30.
for ORT in "$STAGE"/node_modules/onnxruntime-node/bin/napi-v3 \
           "$STAGE"/node_modules/onnxruntime-node/bin/napi-v6; do
  [ -d "$ORT" ] || continue
  rm -rf "$ORT/darwin" "$ORT/win32" "$ORT/linux/arm64"
  rm -f  "$ORT/linux/x64/libonnxruntime_providers_cuda.so" \
         "$ORT/linux/x64/libonnxruntime_providers_tensorrt.so"
done
rm -rf "$STAGE/node_modules/onnxruntime-web"
# NB : sharp est requis dès le chargement du bundle Node de transformers.js
# (utilitaires image) — il doit rester présent même pour un usage texte.
find "$STAGE/node_modules/@huggingface/transformers/dist" -name "*.wasm" -delete
find "$STAGE/node_modules/@huggingface/transformers/dist" -name "*.map" -delete
rm -rf "$SCRATCH"

# ---- Poids du modèle local ----
# Aucun poids dans le paquet : transformers.js télécharge le modèle depuis le
# Hub Hugging Face au premier usage et le met en cache dans DATA_DIR (voir
# web/lib/local-model.js). Le site démarre donc quelle que soit la situation
# réseau : la voie locale est simplement « unavailable » tant que le modèle
# n'est pas rapatrié, et /api/health l'indique.

cp scripts/stage-start.sh "$STAGE/start.sh"
chmod +x "$STAGE/start.sh"

# Garde-fou : les exécutions locales de start.sh (tests) assemblent le modèle
# dans $PWD/data — ce résidu ne doit jamais partir dans le paquet (limite
# 25 Mo/fichier) ; sur le cloud, DATA_DIR=/data vit hors du paquet.
rm -rf "$STAGE/data"

echo "Stage prêt : $STAGE"
echo "  taille : $(du -sh "$STAGE" | cut -f1) — $(find "$STAGE" -type f | wc -l) fichiers"
echo "  fichier le plus lourd : $(find "$STAGE" -type f -printf '%s %p\n' | sort -rn | head -1 | awk '{printf "%.1f Mo — %s\n", $1/1000000, $2}')"
