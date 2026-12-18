# zai-part — toolkit IA modulaire sur z-ai-web-dev-sdk (v2)

`zai-part` est la suite améliorée du projet : une boîte à outils IA unifiée construite sur
[`z-ai-web-dev-sdk`](https://www.npmjs.com/package/z-ai-web-dev-sdk), qui regroupe dans un
CLI unique et une API réutilisable les capacités de chat, de vision, de synthèse vocale,
de reconnaissance vocale, de génération d'images et de vidéos, ainsi que la recherche web.

Vitrine web : <https://outhaume-side.github.io/zai-part/> · Dépôt : <https://github.com/outhaume-side/zai-part>

## Pourquoi cette version améliore le projet

Une première approche consistait en des scripts isolés appelant le SDK individuellement.
`zai-part` corrige leurs limites récurrentes :

| Problème v1 (scripts éparpillés) | Solution v2 (zai-part) |
|---|---|
| Un `ZAI.create()` par script, recréé à chaque appel | Client unique partagé (`src/lib/client.js`) |
| Aucun réessai : un pépin réseau fait échouer le script | `withRetry` + backoff exponentiel + timeout (`src/lib/retry.js`) |
| Réponses rejouées = appels payés deux fois | Cache disque à TTL pour le chat one-shot et la recherche (`src/lib/cache.js`) |
| Historique de conversation perdu à la fin du processus | Sessions multi-tours persistées en JSON (`sessions/`) |
| Sorties éparpillées ou perdues | Tout fichier produit va dans un répertoire configurable (`ZAIP_OUTPUT_DIR`, par défaut `download/`) |
| Une façon de faire par script | CLI unique `zaip` avec registre de commandes et sortie `--json` pour les scripts |
| Secrets et réglages en dur | Configuration par environnement (`ZAIP_*`) + `.env` + `.env.example` documenté |

## Architecture

```
zai-part/
├── package.json           # type: module, binaire zaip, scripts npm
├── .env.example           # réglages documentés (output, logs, cache, timeout, réessais)
├── src/
│   ├── cli.js             # CLI unifié : analyse d'arguments, registre, aide, --json
│   ├── index.js           # API programmatique (import dans vos scripts Node)
│   ├── lib/
│   │   ├── client.js      # instance SDK unique + callSdk (timeout + réessais)
│   │   ├── config.js      # priorité ZAIP_* > .env > défauts ; répertoires et constantes
│   │   ├── logger.js      # logs à niveaux, --quiet
│   │   ├── retry.js       # withRetry (backoff), withTimeout, erreurs récupérables
│   │   └── cache.js       # cache JSON daté dans .cache/
│   └── commands/          # une capacité = un fichier
│       ├── chat.js        # chat one-shot + sessions multi-tours persistées
│       ├── search.js      # web_search avec cache
│       ├── ask.js         # recherche web puis synthèse sourcée par LLM
│       ├── vision.js      # analyse d'image/URL (createVision)
│       ├── image.js       # génération PNG/JPEG (format réel détecté par octets magiques)
│       ├── tts.js         # synthèse vocale wav/pcm
│       ├── asr.js         # transcription audio -> texte
│       └── video.js       # vidéo asynchrone : création de tâche + interrogation
├── web/                   # interface client Next.js (voir « Interface client web »)
│   ├── app/               # page unique à onglets + routes API (chat, search, ask, …)
│   ├── components/        # panneaux React (Chat, Search, Image, Vision, Voice, Video)
│   └── lib/server.js      # store de sessions web + réponses JSON normalisées
├── scripts/demo.mjs       # démonstration end-to-end des 5 capacités
├── sessions/              # sessions de chat (gitignoré)
└── .cache/                # cache de réponses (gitignoré)
```

Principes appliqués :

1. **Une commande = un module** : ajouter une capacité revient à créer un fichier dans
   `src/commands/` et une entrée dans le registre `COMMANDS` de `cli.js` — rien d'autre.
2. **Robustesse systématique** : chaque appel réseau passe par `callSdk()` (timeout
   configurable, réessais avec backoff, erreurs 429/5xx et réseau récupérables).
3. **Coûts maîtrisés** : les réponses recomputables (chat one-shot, recherche) sont mises
   en cache ; `--no-cache` force un recalcul, `--fresh` pour une seule question.
4. **Backend uniquement** : le SDK ne doit jamais être importé dans du code navigateur ;
   `src/index.js` expose l'API pour vos scripts Node.

## Installation

```bash
cd zai-part
npm install
```

L'authentification du SDK repose sur le fichier `.z-ai-config` (recherché dans `./`, `~/`,
puis `/etc/`) — voir la documentation du SDK. Les réglages propres au toolkit se mettent
dans un `.env` copié depuis `.env.example`.

## Utilisation

### CLI

```bash
node src/cli.js help                          # aide complète
node src/cli.js chat "Explique SSE en 3 phrases"
node src/cli.js chat "Et en HTTP/2 ?" -s http  # session multi-tours persistée
node src/cli.js sessions                      # lister les sessions

node src/cli.js ask "Nouvelles fonctionnalités de Node.js 24" --recency 60
node src/cli.js search "GLM-4.6 benchmarks" -c 5

node src/cli.js image "Un renard astronaute, aquarelle" --size 1152x864
node src/cli.js vision capture.png "Que voit-on dans cette image ?"
node src/cli.js tts "Bonjour, test du toolkit." -o bonjour.wav
node src/cli.js asr bonjour.wav               # boucle complète voix -> texte
node src/cli.js video --prompt "Une vague sur du sable" --quality speed --download
```

Sortie machine-readable pour l'automatisation :

```bash
node src/cli.js ask "Qu'est-ce que WebGPU ?" --json > reponse.json
```

### API programmatique

```js
import { runChat, runAsk, runImage, runTts } from './src/index.js';

const reponse = await runChat('Résume la relativité générale.', {
  session: 'physique',            // l'historique est conservé entre les appels
  thinking: false,
});
console.log(reponse.reply);

const synthese = await runAsk('Dernières avancées sur GLM ?', { count: 8 });
console.log(synthese.answer);     // réponse sourcée [1], [2], …
```

## Démonstration de bout en bout

```bash
npm run demo
```

Le script exécute chat one-shot, session multi-tours (test de mémorisation), recherche
web, TTS et génération d'image, et dépose les fichiers produits dans `download/`.

## Interface client web (`zai-part/web`)

Une application **Next.js** (App Router, React 19) qui expose le toolkit dans le navigateur.
Le SDK reste strictement backend : l'UI appelle des routes API du même serveur, jamais le
SDK directement.

| Onglet | Capacités |
|---|---|
| **Chat** | conversations multi-tours, sessions persistées côté serveur, prompt système, thinking |
| **Recherche & Ask** | résultats web bruts + synthèse sourcée avec citations [n] cliquables |
| **Images** | génération, galerie, téléchargement (format réel JPEG/PNG détecté) |
| **Vision** | analyse d'un fichier local (data-URL) ou d'une URL |
| **Voix (TTS/ASR)** | synthèse vocale (voix, vitesse) + transcription (fichier ou micro) |
| **Vidéo** | création de tâche asynchrone, sondage du statut, lecteur intégré |

Routes API : `POST /api/chat`, `GET|DELETE /api/sessions`, `POST /api/search`,
`POST /api/ask`, `POST /api/image`, `POST /api/vision`, `POST /api/tts` (audio binaire),
`POST /api/asr` (multipart), `POST /api/video` (`action: create|status`), `GET /api/health`.

En local :

```bash
cd zai-part/web
npm install
npm run dev        # http://localhost:3000
```

### Vitrine GitHub Pages

Le projet dispose d'une vitrine statique publiée sur GitHub Pages :
**<https://outhaume-side.github.io/zai-part/>** (source : `docs/index.html`).

Pour l'activer sur le dépôt : **Settings → Pages → Build and deployment → Source :
Deploy from a branch → branche `main`, dossier `/docs`** → Save.

GitHub Pages n'héberge que des fichiers statiques : la vitrine présente le projet et
propose le bouton de déploiement, mais elle ne peut pas exécuter les routes API (aucun
backend — un appel SDK côté navigateur exposerait la clé). L'application interactive
complète se déploie donc sur Vercel, voir ci-dessous.

### Déploiement sur Vercel

Le SDK lit normalement un fichier `.z-ai-config` (cwd, `~`, `/etc`). Sur Vercel, le disque
est en lecture seule : `src/lib/client.js` accepte donc la configuration via la variable
d'environnement **`ZAI_CONFIG_JSON`** (contenu JSON du fichier `.z-ai-config`, ex.
`{"baseUrl":"…","apiKey":"…"}`). Si la variable est absente, le comportement fichier
standard est conservé (CLI local inchangé).

1. Ouvrez le flux d'import avec le bouton direct (dépôt et dossier `web`
   présélectionnés), ou manuellement sur [vercel.com](https://vercel.com) :
   **Add New → Project → Import** `outhaume-side/zai-part`.

   [![Déployer avec Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fouthaume-side%2Fzai-part%2Ftree%2Fmain%2Fweb&project-name=zaip-web&repository-name=zai-part&env=ZAI_CONFIG_JSON)

2. **Root Directory** : `web` (présélectionné par le bouton ; le reste du projet est le CLI).
3. **Environment Variables** : ajoutez `ZAI_CONFIG_JSON` avec le contenu JSON de votre
   `.z-ai-config`. Ne commitez jamais ce secret.
4. Deploy. La page affiche un bandeau « SDK non configuré » tant que la variable manque,
   et `GET /api/health` permet de vérifier `{ "sdkConfigured": true }`. Une fois le projet
   créé, chaque `git push` sur `main` déclenche automatiquement un redéploiement — le site
   reste à jour sans action.

### Mode local (site ZCode, sans clé API)

Le site ZCode ([zai-part-f4df.zai-ai.site](https://zai-part-f4df.zai-ai.site)) embarque
un **petit réseau de neurones local** : sans aucune configuration SDK, `/api/chat` bascule
sur un LLM ONNX exécuté sur CPU dans le conteneur (`@huggingface/transformers` +
`onnxruntime-node`). `/api/health` l'indique (`localModel: true`, `localModelStatus`) et
les réponses locales portent `source: "local"` et le champ `model`.

- **Modèle** : `HuggingFaceTB/SmolLM2-135M-Instruct` quantifié **int8** (~137 Mo) —
  le plus gros modèle qui fonctionne et tient sur le runtime ZCode (528 Mo de
  disque **partagés** entre le paquet déployé et `DATA_DIR`, `/tmp` étant sur le
  même volume : SmolLM2-360M int8 = 365 Mo et Qwen2.5-0.5B int8 = 512 Mo n'y
  rentrent pas, et q4f16 exige des tenseurs float16 refusés par onnxruntime 1.21
  sur Node ≥ 24 — deux impasses mesurées en production). Qualité **limitée,
  surtout en français** : ce repli est un chat de dépannage sans clé API, pas un
  substitut au SDK. Un modèle plus gros reste possible via `ZAIP_LOCAL_MODEL` /
  `ZAIP_LOCAL_DTYPE` sur un hébergement au disque plus généreux.
- **Téléchargé au premier usage** : aucun poids dans git ni dans le paquet déployé —
  transformers.js rapatrie le modèle depuis le Hub dans `DATA_DIR` au premier appel
  (repris en cas d'interruption, mis en cache ensuite).
- **Garde anti-crash mémoire** : un flag est écrit avant chaque chargement et effacé une
  fois le modèle prêt. Si le conteneur meurt (OOM — le pic mesuré est ~1,4 Go pour une
  instance de 1 Go), le boot suivant démarre sans modèle local au lieu de reboucler :
  effacez `DATA_DIR/models/local-model-attempt.flag*` pour retenter.
- **Dépendance d'inférence isolée** : `@huggingface/transformers` est installée
  uniquement dans le stage par `scripts/assemble-stage.sh` (jamais dans
  `web/package.json` — le bundle Vercel reste en pur « mode API ») ;
  `web/lib/local-model.js` la résout explicitement à l'exécution (createRequire depuis
  le répertoire du package, robuste hors bundle) et son absence est silencieuse ailleurs.
- **Variables d'environnement** :
  - `ZAIP_LOCAL_MODEL` — identifiant du modèle (défaut : SmolLM2-135M-Instruct) ;
  - `ZAIP_LOCAL_DTYPE` — quantification ONNX (défaut : `int8` ; `q4f16` plus
    compact mais cassé sur Node ≥ 24 avec onnxruntime 1.21) ;
  - `ZAIP_ORT_THREADS` — threads onnxruntime (2 par défaut : mémoire vs vitesse) ;
  - `ZAIP_MODEL_DIR` — cache des poids (défaut : `$DATA_DIR/models`) ;
  - `ZAIP_LOCAL_MODEL_DISABLED` — posé par `start.sh` après un crash mémoire.
- **Regénérer le stage** : `npm run build --workspace=web` puis
  `bash scripts/assemble-stage.sh`, puis déploiement (`zcode-site deploy`).

## Dépannage

- « Configuration file not found » : le SDK n'a trouvé ni `.z-ai-config` ni
  `ZAI_CONFIG_JSON` — voir la section Vercel ci-dessus.
- Les images générées arrivent parfois en JPEG malgré l'extension PNG : le toolkit
  détecte le vrai format par octets magiques et nomme le fichier en conséquence.

## Roadmap proposée

1. **Streaming** : afficher la réponse du chat au fil de l'eau (SSE) au lieu d'attendre la fin.
2. **Résumé automatique de session** : comprimer les sessions longues pour tenir dans le contexte.
3. **Pipeline média** : enchaîner image -> vision (auto-description) -> TTS pour des audios illustrés.
4. **Export de sessions** : Markdown/HTML pour archiver une conversation.
5. **Tests unitaires** : mocks du SDK pour tester retry/cache/CLI sans appels réseau.
6. **CLI installable** : `npm link` pour disposer de `zaip` dans le PATH.

## Notes

- Les réglages par défaut : sortie dans `download/` (relatif au projet), cache 1 h, timeout
  2 min, 3 tentatives — ajustables via `.env` (voir `.env.example`).
- Les sessions et le cache sont gitignorés ; ils restent locaux à ce répertoire.
