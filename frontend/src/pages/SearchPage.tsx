import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { SearchResultDTO } from '@alc/shared';
import { api } from '../api/client';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResultDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      setResults(null);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const data = await api.search(trimmed);
      setResults(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setQuery(initialQuery);
    runSearch(initialQuery);
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearchParams({ q: trimmed });
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">Search Library</h1>
          <p className="page-subtitle">
            Search across saved notes, code blocks, subjects, topics, and captured
            conversations.
          </p>
        </div>
      </div>

      <search>
        <form onSubmit={handleSubmit} className="card row">
          <label htmlFor="library-search" className="visually-hidden">
            Search query
          </label>
          <input
            id="library-search"
            name="q"
            type="search"
            className="input"
            style={{ flex: 1 }}
            placeholder="e.g., while loop, GIN index, async/await..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            spellCheck={false}
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Searching...' : 'Search'}
          </button>
        </form>
      </search>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {results && (
        <div className="stack">
          <section className="card stack">
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
              Notes ({results.notes.length})
            </h2>
            {results.notes.length === 0 ? (
              <p className="field-hint" style={{ margin: 0 }}>
                No matching notes.
              </p>
            ) : (
              results.notes.map((n) => (
                <Link
                  key={n.id}
                  to={`/notes/${n.id}`}
                  className="card card-interactive"
                  style={{ padding: '0.85rem', textDecoration: 'none', color: 'inherit' }}
                >
                  <strong>{n.title}</strong>
                  <div className="row" style={{ marginTop: '0.3rem' }}>
                    {n.subjectName && (
                      <span className="badge badge-accent">{n.subjectName}</span>
                    )}
                    {n.topicName && <span className="badge">{n.topicName}</span>}
                  </div>
                </Link>
              ))
            )}
          </section>

          <section className="card stack">
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
              Conversations ({results.conversations.length})
            </h2>
            {results.conversations.length === 0 ? (
              <p className="field-hint" style={{ margin: 0 }}>
                No matching conversations.
              </p>
            ) : (
              results.conversations.map((c) => (
                <Link
                  key={c.id}
                  to={`/conversations/${c.id}`}
                  className="card card-interactive"
                  style={{ padding: '0.85rem', textDecoration: 'none', color: 'inherit' }}
                >
                  <strong>{c.title}</strong>
                  <div className="field-hint">
                    {c.source} • {c.messageCount} messages
                  </div>
                </Link>
              ))
            )}
          </section>

          {(results.subjects.length > 0 || results.topics.length > 0) && (
            <section className="card stack">
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Subjects & Topics</h2>
              <div className="row">
                {results.subjects.map((s) => (
                  <Link
                    key={s.id}
                    to={`/notes?subjectId=${s.id}`}
                    className="badge badge-accent"
                  >
                    Subject: {s.name}
                  </Link>
                ))}
                {results.topics.map((t) => (
                  <Link
                    key={t.id}
                    to={`/notes?subjectId=${t.subjectId}&topicId=${t.id}`}
                    className="badge"
                  >
                    Topic: {t.name}
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
