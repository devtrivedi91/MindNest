import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ExternalLink, Trash2 } from 'lucide-react';
import type { ConversationDTO } from '@alc/shared';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function ConversationsPage() {
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [showImport, setShowImport] = useState(false);
  const [title, setTitle] = useState('');
  const [rawText, setRawText] = useState('');
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConversationDTO | null>(null);
  const navigate = useNavigate();

  const loadConversations = async () => {
    const res = await api.listConversations();
    setConversations(res.conversations);
  };

  useEffect(() => {
    loadConversations().catch((err) => setError(err.message));
  }, []);

  const handleManualImport = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setImporting(true);
    try {
      const res = await api.importManualConversation({
        title: title.trim(),
        rawText: rawText.trim(),
      });
      setTitle('');
      setRawText('');
      setShowImport(false);
      navigate(`/conversations/${res.conversation.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Manual import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.deleteConversation(deleteTarget.id);
      setDeleteTarget(null);
      await loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete conversation.');
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">Captured Conversations</h1>
          <p className="page-subtitle">
            Review captured ChatGPT threads or import conversation text manually.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowImport((prev) => !prev)}
        >
          {showImport ? 'Hide Manual Import' : 'Manual Import'}
        </button>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {showImport && (
        <form onSubmit={handleManualImport} className="card stack">
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Manual Conversation Import</h2>
          <p className="field-hint" style={{ margin: 0 }}>
            Paste a transcript with optional <code>You:</code> / <code>ChatGPT:</code> markers,
            or paste any Markdown explanation directly.
          </p>
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="manual-title">
              Title
            </label>
            <input
              id="manual-title"
              className="input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., PostgreSQL Indexing Chat"
            />
          </div>
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="manual-text">
              Conversation text or Markdown
            </label>
            <textarea
              id="manual-text"
              className="textarea"
              style={{ minHeight: 180 }}
              required
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={'You:\nExplain B-tree vs GIN indexes.\n\nChatGPT:\n...'}
            />
          </div>
          <div className="row">
            <button type="submit" className="btn btn-primary" disabled={importing}>
              {importing ? 'Importing...' : 'Import Conversation'}
            </button>
          </div>
        </form>
      )}

      {conversations.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          No conversations captured yet. Use the Chrome extension on ChatGPT or click{' '}
          <strong>Manual Import</strong> above.
        </div>
      ) : (
        <div className="stack">
          {conversations.map((conv) => (
            <div key={conv.id} className="card row-between">
              <div>
                <Link
                  to={`/conversations/${conv.id}`}
                  style={{ fontWeight: 600, fontSize: '1.05rem' }}
                >
                  {conv.title}
                </Link>
                <div className="row" style={{ marginTop: '0.4rem' }}>
                  <span className="badge">{conv.source}</span>
                  <span className="badge">{conv.messageCount} messages</span>
                  <span className="badge">{conv.noteCount ?? 0} notes</span>
                  <span
                    className={`badge ${conv.status === 'processed' ? 'badge-success' : ''}`}
                  >
                    {conv.status}
                  </span>
                  <span className="field-hint">
                    Captured {new Date(conv.capturedAt).toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="row">
                {conv.originalUrl && (
                  <a
                    href={conv.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    <span>Source</span>
                  </a>
                )}
                <Link to={`/conversations/${conv.id}`} className="btn btn-sm btn-primary">
                  Select & Generate
                </Link>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  aria-label={`Delete ${conv.title}`}
                  onClick={() => setDeleteTarget(conv)}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete captured conversation?"
        description={`Delete "${deleteTarget?.title ?? ''}" and its captured messages? Previously saved notes will remain, with their source conversation reference cleared.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
