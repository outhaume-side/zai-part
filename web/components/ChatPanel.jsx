'use client';

// ChatPanel — conversation multi-tours avec sessions persistées côté serveur.
import { useCallback, useEffect, useRef, useState } from 'react';
import { deleteJson, getJson, nowTime, postJson } from './client.js';

const DEFAULT_SYSTEM = 'Tu es un assistant francophone concis et précis.';

export default function ChatPanel() {
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [prompt, setPrompt] = useState('');
  const [system, setSystem] = useState(DEFAULT_SYSTEM);
  const [thinking, setThinking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);

  const refreshSessions = useCallback(async () => {
    try {
      const data = await getJson('/api/sessions');
      setSessions(data.sessions || []);
    } catch {
      /* la liste est accessoire : on ignore */
    }
  }, []);

  useEffect(() => { refreshSessions(); }, [refreshSessions]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, busy]);

  async function openSession(id) {
    setError('');
    try {
      const data = await getJson(`/api/sessions?id=${encodeURIComponent(id)}`);
      setSessionId(id);
      setMessages(data.session?.messages || []);
      if (data.session?.system) setSystem(data.session.system);
    } catch (e) {
      setError(e.message);
    }
  }

  function newSession() {
    setSessionId(null);
    setMessages([]);
    setError('');
  }

  async function removeSession(id) {
    try {
      await deleteJson(`/api/sessions?id=${encodeURIComponent(id)}`);
      if (id === sessionId) newSession();
      refreshSessions();
    } catch (e) {
      setError(e.message);
    }
  }

  async function send() {
    const text = prompt.trim();
    if (!text || busy) return;
    setBusy(true);
    setError('');
    setPrompt('');
    setMessages((m) => [...m, { role: 'user', content: text, ts: new Date().toISOString() }]);
    try {
      const data = await postJson('/api/chat', { prompt: text, sessionId, system, thinking });
      setSessionId(data.sessionId);
      setMessages((m) => [
        ...m,
        { role: 'assistant', content: data.reply, thinking: data.thinking, source: data.source, ts: new Date().toISOString() },
      ]);
      refreshSessions();
    } catch (e) {
      setError(e.message);
      setPrompt(text); // le texte est restitué pour ne rien perdre
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="chat-wrap">
      <div className="card">
        <h2>Sessions</h2>
        <p className="hint">L’historique est conservé côté serveur.</p>
        <button className="btn btn-primary" style={{ width: '100%' }} onClick={newSession}>+ Nouvelle session</button>
        <div className="session-list" style={{ marginTop: 12 }}>
          {sessions.length === 0 && <div className="empty">Aucune session</div>}
          {sessions.map((s) => (
            <div
              key={s.id}
              className={`session-item ${s.id === sessionId ? 'active' : ''}`}
              onClick={() => openSession(s.id)}
            >
              <div className="title">{s.title}</div>
              <div className="meta">
                <span>{s.turns} msg</span>
                <button
                  className="btn btn-small btn-danger"
                  onClick={(e) => { e.stopPropagation(); removeSession(s.id); }}
                >Suppr.</button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card">
        <h2>Conversation {sessionId ? <span className="badge">{sessionId}</span> : ''}</h2>
        <p className="hint">Entrée pour envoyer · Maj+Entrée pour un retour à la ligne.</p>

        <div className="chat-scroll" ref={scrollRef}>
          {messages.length === 0 && !busy && (
            <div className="empty">Posez votre première question…</div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`bubble ${m.role}`}>
              {m.content}
              {m.thinking ? (
                <details className="thinking">
                  <summary>Raisonnement du modèle</summary>
                  <pre>{m.thinking}</pre>
                </details>
              ) : null}
              {m.ts ? <div className="bubble-time">{nowTime()}{m.source === 'local' ? ' · modèle local' : ''}</div> : null}
            </div>
          ))}
          {busy && <div className="bubble assistant"><span className="spinner" /> Le modèle réfléchit…</div>}
        </div>

        {error && <div className="error-box">{error}</div>}

        <label className="label">Prompt système</label>
        <input className="input" value={system} onChange={(e) => setSystem(e.target.value)} />

        <div className="row" style={{ marginTop: 10 }}>
          <label className="row" style={{ gap: 6, fontSize: 13, color: 'var(--muted)' }}>
            <input type="checkbox" checked={thinking} onChange={(e) => setThinking(e.target.checked)} />
            Raisonnement (thinking)
          </label>
          <div className="spacer" />
        </div>

        <textarea
          className="textarea"
          style={{ marginTop: 8 }}
          placeholder="Votre message…"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); }
          }}
        />
        <div className="row end" style={{ marginTop: 10 }}>
          <button className="btn btn-primary" onClick={send} disabled={busy || !prompt.trim()}>
            {busy ? <span className="spinner" /> : 'Envoyer'}
          </button>
        </div>
      </div>
    </div>
  );
}
