// demo.mjs — Démonstration end-to-end du toolkit zai-part.
// Exécute les 4 capacités principales avec de vrais appels SDK et des sorties dans download/.
// Lancer : node scripts/demo.mjs
import { runChat } from '../src/commands/chat.js';
import { runSearch, formatResults } from '../src/commands/search.js';
import { runTts } from '../src/commands/tts.js';
import { runImage } from '../src/commands/image.js';

const titre = (txt) => console.log(`\n=== ${txt} ===`);

async function main() {
  titre('1. Chat one-shot');
  const c1 = await runChat('En une phrase : pourquoi le ciel est-il bleu ?', { fresh: true });
  console.log(c1.reply);

  titre('2. Chat multi-tours (session persistée)');
  const sId = `demo-${Date.now().toString(36)}`;
  await runChat('Retiens ce mot-clé : "baobab". Confirme en un mot.', { session: sId });
  const c2 = await runChat('Quel était le mot-clé que je t’ai demandé de retenir ?', { session: sId });
  console.log(c2.reply);

  titre('3. Recherche web');
  const results = await runSearch('GLM model Z.ai', { count: 3 });
  console.log(formatResults(results));

  titre('4. Synthèse vocale');
  const tts = await runTts(
    'Bonjour ! Ceci est un test de synthèse vocale généré par le toolkit zai-part.',
    { output: 'zai-part-demo.wav' },
  );
  console.log(`Audio : ${tts.file} (${Math.round(tts.bytes / 1024)} Ko)`);

  titre('5. Génération d’image');
  const img = await runImage('Un renard astronaute contemplant la Terre depuis la Lune, style aquarelle', {
    output: 'zai-part-demo.png',
    size: '1152x864',
  });
  console.log(`Image : ${img.file} (${Math.round(img.bytes / 1024)} Ko, ${img.size})`);

  console.log('\nDémo terminée avec succès.');
}

main().catch((err) => {
  console.error('[erreur] demo :', err.message);
  process.exit(1);
});
