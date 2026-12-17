'use client';

// VoicePanel — synthèse vocale (TTS) et transcription (ASR), avec enregistrement micro.
import { useRef, useState } from 'react';
import { postForBinary, postJson } from './client.js';

export default function VoicePanel() {
  /* ----- TTS ----- */
  const [text, setText] = useState('Bonjour, ceci est un test du toolkit zai-part.');
  const [voice, setVoice] = useState('tongtong');
  const [speed, setSpeed] = useState(1);
  const [ttsUrl, setTtsUrl] = useState('');
  const [ttsBusy, setTtsBusy] = useState(false);
  const [ttsError, setTtsError] = useState('');

  async function speak() {
    if (!text.trim() || ttsBusy) return;
    setTtsBusy(true);
    setTtsError('');
    try {
      const blob = await postForBinary('/api/tts', { text: text.trim(), voice, speed });
      if (ttsUrl) URL.revokeObjectURL(ttsUrl);
      setTtsUrl(URL.createObjectURL(blob));
    } catch (e) {
      setTtsError(e.message);
    } finally {
      setTtsBusy(false);
    }
  }

  /* ----- ASR ----- */
  const [audio, setAudio] = useState(null); // { blob, name }
  const [transcript, setTranscript] = useState('');
  const [asrBusy, setAsrBusy] = useState(false);
  const [asrError, setAsrError] = useState('');
  const [recording, setRecording] = useState(false);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  function pickAudio(file) {
    if (!file) return;
    setAudio({ blob: file, name: file.name });
    setTranscript('');
    setAsrError('');
  }

  async function toggleRecord() {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setAsrError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => chunksRef.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        setAudio({ blob, name: 'enregistrement.webm' });
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setAsrError('Micro indisponible ou permission refusée. Utilisez l’import de fichier.');
    }
  }

  async function transcribe() {
    if (!audio || asrBusy) return;
    setAsrBusy(true);
    setAsrError('');
    try {
      const form = new FormData();
      form.append('file', audio.blob, audio.name);
      const res = await fetch('/api/asr', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({ ok: false, error: `Réponse illisible (HTTP ${res.status})` }));
      if (!res.ok || data.ok === false) throw new Error(data.error || `Erreur HTTP ${res.status}`);
      setTranscript(data.text);
    } catch (e) {
      setAsrError(e.message);
    } finally {
      setAsrBusy(false);
    }
  }

  return (
    <div className="grid-2">
      <div className="card">
        <h2>Synthèse vocale (TTS)</h2>
        <p className="hint">Texte → audio WAV. Max 1 000 caractères.</p>
        <textarea
          className="textarea"
          value={text}
          maxLength={1000}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="row" style={{ marginTop: 10 }}>
          <div>
            <label className="label">Voix</label>
            <input className="input field-narrow" value={voice} onChange={(e) => setVoice(e.target.value)} />
          </div>
          <div style={{ flex: 1, minWidth: 160 }}>
            <label className="label">Vitesse : {speed.toFixed(1)}×</label>
            <input
              type="range" min="0.5" max="2" step="0.1" value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </div>
          <div className="spacer" />
          <button className="btn btn-primary" onClick={speak} disabled={ttsBusy || !text.trim()}>
            {ttsBusy ? <span className="spinner" /> : 'Synthétiser'}
          </button>
        </div>
        {ttsError && <div className="error-box">{ttsError}</div>}
        {ttsUrl && (
          <div style={{ marginTop: 12 }}>
            <audio controls src={ttsUrl} />
            <div className="row end"><a className="btn btn-small" href={ttsUrl} download="zai-part-tts.wav">Télécharger WAV</a></div>
          </div>
        )}
      </div>

      <div className="card">
        <h2>Transcription (ASR)</h2>
        <p className="hint">Importez un fichier audio ou enregistrez-vous au micro.</p>
        <div className="row">
          <input
            type="file" accept="audio/*"
            onChange={(e) => pickAudio(e.target.files?.[0])}
            style={{ color: 'var(--muted)', fontSize: 13 }}
          />
          <div className="spacer" />
          <button className={`btn ${recording ? 'btn-danger' : ''}`} onClick={toggleRecord}>
            {recording ? 'Arrêter l’enregistrement' : 'Enregistrer au micro'}
          </button>
        </div>
        {audio && (
          <div style={{ marginTop: 12 }}>
            <audio controls src={URL.createObjectURL(audio.blob)} onPlay={() => {}} />
            <div className="row end" style={{ marginTop: 8 }}>
              <span className="badge">{audio.name}</span>
              <button className="btn btn-primary" onClick={transcribe} disabled={asrBusy}>
                {asrBusy ? <span className="spinner" /> : 'Transcrire'}
              </button>
            </div>
          </div>
        )}
        {asrError && <div className="error-box">{asrError}</div>}
        {transcript && (
          <div className="card answer" style={{ marginTop: 12 }}>
            <div className="answer-body">{transcript}</div>
            <div className="row end" style={{ marginTop: 8 }}>
              <button className="btn btn-small" onClick={() => navigator.clipboard?.writeText(transcript)}>
                Copier
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
