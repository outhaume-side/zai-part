'use client';

// page.js — coquille de l'interface : santé de l'API, onglets, panneaux.
import { useEffect, useState } from 'react';
import ChatPanel from '../components/ChatPanel.jsx';
import SearchPanel from '../components/SearchPanel.jsx';
import ImagePanel from '../components/ImagePanel.jsx';
import VisionPanel from '../components/VisionPanel.jsx';
import VoicePanel from '../components/VoicePanel.jsx';
import VideoPanel from '../components/VideoPanel.jsx';

const TABS = [
  ['chat', 'Chat'],
  ['search', 'Recherche & Ask'],
  ['image', 'Images'],
  ['vision', 'Vision'],
  ['voice', 'Voix (TTS / ASR)'],
  ['video', 'Vidéo'],
];

export default function Home() {
  const [tab, setTab] = useState('chat');
  const [health, setHealth] = useState(null); // { sdkConfigured, localModel, localModelStatus }

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => setHealth(d))
      .catch(() => setHealth({ ok: false }));
  }, []);

  return (
    <div className="container">
      <header className="topbar">
        <div>
          <div className="brand">zai-part</div>
          <div className="subtitle">Interface client du toolkit IA — chat, recherche, images, vision, voix et vidéo sur z-ai-web-dev-sdk.</div>
        </div>
        <div className="spacer" />
        <div className={`pill ${health?.ok ? 'up' : ''}`}>
          <span className="dot" />
          {health?.ok ? (health.sdkConfigured ? 'SDK configuré' : health.localModel ? 'Mode local' : 'SDK non configuré') : 'API injoignable'}
        </div>
      </header>

      {health?.ok && !health.sdkConfigured && (
        <div className="warn-banner">
          {health.localModel ? (
            <>
              Clé API absente : le chat répond tout de même via le modèle local embarqué
              (Qwen3-0.6B — réponses basiques). Images, voix, vidéo et recherche restent
              indisponibles sans la variable <code className="inline">ZAI_CONFIG_JSON</code>.
            </>
          ) : (
            <>
              Le SDK n’a pas trouvé sa configuration : sur cet hébergement, définissez la variable
              d’environnement <code className="inline">ZAI_CONFIG_JSON</code> (contenu JSON de votre
              fichier <code className="inline">.z-ai-config</code>), puis redéployez. En local,
              placez simplement <code className="inline">.z-ai-config</code> dans le projet ou votre dossier personnel.
            </>
          )}
        </div>
      )}

      <nav className="tabs">
        {TABS.map(([id, label]) => (
          <button key={id} className={`tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </nav>

      <main>
        {tab === 'chat' && <ChatPanel />}
        {tab === 'search' && <SearchPanel />}
        {tab === 'image' && <ImagePanel />}
        {tab === 'vision' && <VisionPanel />}
        {tab === 'voice' && <VoicePanel />}
        {tab === 'video' && <VideoPanel />}
      </main>

      <footer className="footer">
        zai-part v2.1.0 — SDK strictement backend : toutes les capacités passent par les routes
        API de ce serveur, jamais depuis le navigateur. Un modèle local embarqué prend le relais
        du chat quand le SDK n’est pas configuré.
      </footer>
    </div>
  );
}
