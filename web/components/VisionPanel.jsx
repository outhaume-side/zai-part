'use client';

// VisionPanel — analyse d'une image (fichier local ou URL) par le modèle de vision.
import { useRef, useState } from 'react';
import { postJson } from './client.js';

export default function VisionPanel() {
  const [source, setSource] = useState('file'); // 'file' | 'url'
  const [dataUrl, setDataUrl] = useState('');
  const [url, setUrl] = useState('');
  const [question, setQuestion] = useState('Que voit-on dans cette image ?');
  const [answer, setAnswer] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  function pickFile(file) {
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setError('Image trop volumineuse (max 15 Mo).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  }

  async function analyze() {
    const image = source === 'file' ? dataUrl : url.trim();
    if (!image || busy) return;
    setBusy(true);
    setError('');
    setAnswer('');
    try {
      const data = await postJson('/api/vision', { image, question: question.trim() });
      setAnswer(data.answer);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid-2">
      <div className="card">
        <h2>Image à analyser</h2>
        <div className="row" style={{ marginBottom: 6 }}>
          <button className={`btn btn-small ${source === 'file' ? 'btn-primary' : ''}`} onClick={() => setSource('file')}>Fichier</button>
          <button className={`btn btn-small ${source === 'url' ? 'btn-primary' : ''}`} onClick={() => setSource('url')}>URL</button>
        </div>

        {source === 'file' ? (
          <div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
              onChange={(e) => pickFile(e.target.files?.[0])}
              style={{ color: 'var(--muted)', fontSize: 13 }}
            />
            {dataUrl && <img className="preview-img" src={dataUrl} alt="aperçu" />}
          </div>
        ) : (
          <input
            className="input"
            placeholder="https://exemple.com/image.jpg"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        )}

        <label className="label">Question</label>
        <textarea
          className="textarea"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
        />
        <div className="row end" style={{ marginTop: 10 }}>
          <button
            className="btn btn-primary"
            onClick={analyze}
            disabled={busy || (source === 'file' ? !dataUrl : !url.trim())}
          >
            {busy ? <span className="spinner" /> : 'Analyser'}
          </button>
        </div>
      </div>

      <div className="card">
        <h2>Analyse</h2>
        <p className="hint">Le modèle décrit ce qui est réellement visible, sans invention.</p>
        {error && <div className="error-box">{error}</div>}
        {answer
          ? <div className="answer-body" style={{ whiteSpace: 'pre-wrap' }}>{answer}</div>
          : !error && <div className="empty">L’analyse apparaîtra ici.</div>}
      </div>
    </div>
  );
}
