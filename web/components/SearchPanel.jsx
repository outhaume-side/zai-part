'use client';

// SearchPanel — recherche web simple et synthèse sourcée (Ask).
import { useState } from 'react';
import { postJson } from './client.js';

function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** Transforme [2] dans la réponse en lien vers la source n°2. */
function renderAnswer(answer, sources) {
  const parts = answer.split(/(\[\d+\])/g);
  return parts.map((p, i) => {
    const m = p.match(/^\[(\d+)\]$/);
    if (m && sources[Number(m[1]) - 1]?.url) {
      return <a key={i} href={sources[Number(m[1]) - 1].url} target="_blank" rel="noreferrer">[{m[1]}]</a>;
    }
    return <span key={i}>{p}</span>;
  });
}

export default function SearchPanel() {
  const [query, setQuery] = useState('');
  const [count, setCount] = useState(8);
  const [recency, setRecency] = useState('');
  const [results, setResults] = useState(null);
  const [askResult, setAskResult] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  function params() {
    return {
      query: query.trim(),
      count,
      recencyDays: recency ? Number(recency) : null,
    };
  }

  async function search() {
    if (!query.trim()) return;
    setBusy('search');
    setError('');
    setAskResult(null);
    try {
      const data = await postJson('/api/search', params());
      setResults(data.results || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  async function ask() {
    if (!query.trim()) return;
    setBusy('ask');
    setError('');
    try {
      const data = await postJson('/api/ask', params());
      setAskResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  }

  return (
    <div>
      <div className="card">
        <h2>Recherche web &amp; synthèse sourcée</h2>
        <p className="hint">
          « Rechercher » liste les résultats bruts · « Synthèse » interroge le LLM
          contraint aux résultats trouvés, avec citations [n].
        </p>
        <textarea
          className="textarea"
          placeholder="Votre question ou requête… (ex. « Nouveautés de Node.js 24 »)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="row" style={{ marginTop: 10 }}>
          <div>
            <label className="label">Résultats</label>
            <select className="select field-narrow" value={count} onChange={(e) => setCount(Number(e.target.value))}>
              <option value={5}>5</option>
              <option value={8}>8</option>
              <option value={10}>10</option>
            </select>
          </div>
          <div>
            <label className="label">Fraîcheur (jours)</label>
            <input
              className="input field-narrow"
              type="number"
              min="1"
              placeholder="illimitée"
              value={recency}
              onChange={(e) => setRecency(e.target.value)}
            />
          </div>
          <div className="spacer" />
          <button className="btn" onClick={search} disabled={busy || !query.trim()}>
            {busy === 'search' ? <span className="spinner" /> : 'Rechercher'}
          </button>
          <button className="btn btn-primary" onClick={ask} disabled={busy || !query.trim()}>
            {busy === 'ask' ? <span className="spinner" /> : 'Synthèse sourcée (Ask)'}
          </button>
        </div>
      </div>

      {error && <div className="error-box">{error}</div>}

      {askResult && (
        <div className="card answer">
          <h2>Synthèse sourcée</h2>
          <div className="answer-body" style={{ marginTop: 8 }}>
            {renderAnswer(askResult.answer, askResult.sources || [])}
          </div>
          {(askResult.sources?.length || 0) > 0 && (
            <ol className="sources-list">
              {askResult.sources.map((s, i) => (
                <li key={i}><a href={s.url} target="_blank" rel="noreferrer">{s.title || s.url}</a></li>
              ))}
            </ol>
          )}
        </div>
      )}

      {results && (
        <div className="card">
          <h2>Résultats ({results.length})</h2>
          {results.length === 0 && <div className="empty">Aucun résultat.</div>}
          {results.map((r, i) => (
            <div className="result-card" key={i}>
              <div className="r-title"><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a></div>
              <div>
                {r.date && <span className="badge">{r.date}</span>}
                {domain(r.url) && <span className="badge">{domain(r.url)}</span>}
              </div>
              {r.snippet && <div className="r-snippet">{r.snippet}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
