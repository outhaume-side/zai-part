'use client';

// ImagePanel — génération d'images, galerie locale avec téléchargement.
import { useState } from 'react';
import { postJson } from './client.js';

const SIZES = [
  ['1024x1024', 'Carré 1024×1024'],
  ['768x1344', 'Portrait 768×1344'],
  ['864x1152', 'Portrait 864×1152'],
  ['1344x768', 'Paysage 1344×768'],
  ['1152x864', 'Paysage 1152×864'],
  ['1440x720', 'Bannière 1440×720'],
  ['720x1440', 'Vertical 720×1440'],
];

export default function ImagePanel() {
  const [prompt, setPrompt] = useState('');
  const [size, setSize] = useState('1024x1024');
  const [shots, setShots] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function generate() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await postJson('/api/image', { prompt: prompt.trim(), size });
      setShots((s) => [{ ...data, prompt: prompt.trim(), at: new Date().toLocaleTimeString('fr-FR') }, ...s]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="card">
        <h2>Génération d’images</h2>
        <p className="hint">Le PNG est renvoyé au navigateur et sauvegardé aussi dans le répertoire de sortie du toolkit (si le disque le permet).</p>
        <textarea
          className="textarea"
          placeholder="Décrivez l’image… (ex. « Un renard astronaute, aquarelle »)"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <div className="row" style={{ marginTop: 10 }}>
          <div>
            <label className="label">Format</label>
            <select className="select field-narrow" value={size} onChange={(e) => setSize(e.target.value)}>
              {SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <div className="spacer" />
          <button className="btn btn-primary" onClick={generate} disabled={busy || !prompt.trim()}>
            {busy ? <span className="spinner" /> : 'Générer'}
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      {shots.length > 0 && (
        <div className="card">
          <h2>Galerie ({shots.length})</h2>
          <div className="gallery" style={{ marginTop: 12 }}>
            {shots.map((s, i) => (
              <div className="shot" key={i}>
                <img src={s.dataUrl} alt={s.prompt} />
                <div className="meta">
                  <span title={s.prompt}>{s.size} · {Math.round(s.bytes / 1024)} Ko · {s.at}</span>
                  <a className="btn btn-small" href={s.dataUrl} download={`zai-part-${i + 1}.${s.dataUrl.startsWith('data:image/jpeg') ? 'jpg' : 'png'}`}>Fichier</a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
