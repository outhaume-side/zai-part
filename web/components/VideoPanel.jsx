'use client';

// VideoPanel — génération vidéo : création de tâche puis sondage du statut.
import { useEffect, useRef, useState } from 'react';
import { postJson } from './client.js';

const POLL_MS = 5000;
const POLL_MAX = 60; // ~5 minutes de sondage côté navigateur

export default function VideoPanel() {
  const [prompt, setPrompt] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [quality, setQuality] = useState('speed');
  const [duration, setDuration] = useState(5);
  const [withAudio, setWithAudio] = useState(false);
  const [task, setTask] = useState(null); // { taskId, status, url }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const timerRef = useRef(null);
  const pollCountRef = useRef(0);

  useEffect(() => () => clearInterval(timerRef.current), []);

  function startPolling(taskId) {
    clearInterval(timerRef.current);
    pollCountRef.current = 0;
    timerRef.current = setInterval(async () => {
      pollCountRef.current += 1;
      if (pollCountRef.current > POLL_MAX) {
        clearInterval(timerRef.current);
        setError('Sondage interrompu : la tâche prend trop de temps. Réessayez plus tard avec son identifiant.');
        return;
      }
      try {
        const data = await postJson('/api/video', { action: 'status', taskId });
        setTask(data);
        if (data.status === 'SUCCESS' || data.status === 'FAIL') {
          clearInterval(timerRef.current);
          if (data.status === 'FAIL') setError('La génération vidéo a échoué côté modèle.');
        }
      } catch {
        /* un sondage raté ne doit pas casser la boucle */
      }
    }, POLL_MS);
  }

  async function create() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setError('');
    setTask(null);
    try {
      const data = await postJson('/api/video', {
        action: 'create',
        prompt: prompt.trim(),
        imageUrl: imageUrl.trim() || undefined,
        quality,
        duration,
        withAudio,
      });
      setTask(data);
      startPolling(data.taskId);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const statusLabel = {
    SUBMITTED: 'Soumise',
    PROCESSING: 'En cours de génération…',
    SUCCESS: 'Terminée',
    FAIL: 'Échec',
    INCONNU: 'Statut inconnu',
  }[task?.status] || task?.status;

  return (
    <div>
      <div className="card">
        <h2>Génération de vidéo</h2>
        <p className="hint">
          La tâche est asynchrone (quelques minutes). Le navigateur sonde le statut
          toutes les 5 secondes et affiche la vidéo quand elle est prête.
        </p>
        <textarea
          className="textarea"
          placeholder="Décrivez la vidéo… (ex. « Une vague douce sur du sable doré »)"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
        />
        <label className="label">Image de départ (optionnelle, URL http(s))</label>
        <input
          className="input"
          placeholder="https://exemple.com/depart.jpg"
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
        />
        <div className="row" style={{ marginTop: 10 }}>
          <div>
            <label className="label">Qualité</label>
            <select className="select field-narrow" value={quality} onChange={(e) => setQuality(e.target.value)}>
              <option value="speed">Rapide</option>
              <option value="quality">Qualité</option>
            </select>
          </div>
          <div>
            <label className="label">Durée</label>
            <select className="select field-narrow" value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
              <option value={5}>5 s</option>
              <option value={10}>10 s</option>
            </select>
          </div>
          <label className="row" style={{ gap: 6, fontSize: 13, color: 'var(--muted)', marginTop: 20 }}>
            <input type="checkbox" checked={withAudio} onChange={(e) => setWithAudio(e.target.checked)} />
            Avec audio
          </label>
          <div className="spacer" />
          <button
            className="btn btn-primary"
            onClick={create}
            disabled={busy || !prompt.trim() || Boolean(task && ['SUBMITTED', 'PROCESSING'].includes(task.status))}
          >
            {busy ? <span className="spinner" /> : 'Lancer la génération'}
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      {task && (
        <div className="card">
          <h2>Tâche <span className="badge">{task.taskId}</span></h2>
          <div className="row" style={{ margin: '8px 0' }}>
            {['SUBMITTED', 'PROCESSING'].includes(task.status)
              ? <span className="spinner" />
              : null}
            <span>{statusLabel}</span>
          </div>
          {task.url && <video controls src={task.url} />}
          {task.url && (
            <div className="row end"><a className="btn btn-small" href={task.url} target="_blank" rel="noreferrer">Ouvrir la vidéo</a></div>
          )}
        </div>
      )}
    </div>
  );
}
