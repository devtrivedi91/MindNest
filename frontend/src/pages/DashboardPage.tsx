import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, FileText, FolderTree, MessageSquare, Sparkles } from 'lucide-react';
import type { ConversationDTO, NoteDTO, SubjectDTO } from '@alc/shared';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export function DashboardPage() {
  const { user } = useAuth();
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [conversations, setConversations] = useState<ConversationDTO[]>([]);
  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [aiStatus, setAiStatus] = useState<{
    configured: boolean;
    provider: 'ollama' | 'openai' | 'gemini';
    model: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [subjRes, convRes, notesRes, healthRes] = await Promise.all([
          api.listSubjects(),
          api.listConversations(),
          api.listNotes(),
          api.health(),
        ]);
        if (!active) return;
        setSubjects(subjRes.subjects);
        setConversations(convRes.conversations);
        setNotes(notesRes.notes);
        setAiStatus({
          configured: healthRes.aiConfigured,
          provider: healthRes.aiProvider,
          model: healthRes.aiModel,
        });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return <p style={{ color: 'var(--text-muted)' }}>Loading your learning library...</p>;
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            Welcome back{user?.displayName ? `, ${user.displayName}` : ''}
          </h1>
          <p className="page-subtitle">
            Learn once, capture the knowledge, organize it, and revise it whenever needed.
          </p>
        </div>
        <div className="row">
          <Link to="/conversations" className="btn btn-primary">
            Capture / Import Chat
          </Link>
          <Link to="/notes" className="btn">
            New Manual Note
          </Link>
        </div>
      </div>

      {aiStatus && !aiStatus.configured && (
        <div className="alert alert-info">
          <strong>AI generation status:</strong>{' '}
          {aiStatus.provider === 'gemini' ? (
            <>Set <code>GEMINI_API_KEY</code> in <code>backend/.env</code>.</>
          ) : aiStatus.provider === 'openai' ? (
            <>Set <code>OPENAI_API_KEY</code> in <code>backend/.env</code>.</>
          ) : (
            <>Start Ollama and ensure the configured model is available.</>
          )}{' '}
          Capturing conversations and creating/editing notes manually work right now.
        </div>
      )}

      {aiStatus?.configured && (
        <div className="alert alert-success">
          <strong>AI Provider active:</strong>{' '}
          {aiStatus.provider === 'ollama'
            ? 'Local Ollama'
            : aiStatus.provider === 'gemini'
              ? 'Google Gemini'
              : 'OpenAI'} (
          <code>{aiStatus.model}</code>)
        </div>
      )}

      <div className="grid-3">
        <div className="card">
          <div className="row-between">
            <span style={{ color: 'var(--text-muted)' }}>Subjects</span>
            <FolderTree size={18} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '0.35rem' }}>
            {subjects.length}
          </div>
        </div>
        <div className="card">
          <div className="row-between">
            <span style={{ color: 'var(--text-muted)' }}>Captured Conversations</span>
            <MessageSquare size={18} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '0.35rem' }}>
            {conversations.length}
          </div>
        </div>
        <div className="card">
          <div className="row-between">
            <span style={{ color: 'var(--text-muted)' }}>Saved Study Notes</span>
            <FileText size={18} aria-hidden="true" />
          </div>
          <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '0.35rem' }}>
            {notes.length}
          </div>
        </div>
      </div>

      <div className="card stack">
        <div className="row-between">
          <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
            <Sparkles size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Capture workflow
          </h2>
          <Link to="/settings" className="btn btn-sm">
            Connect Chrome Extension
          </Link>
        </div>
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          1. Capture a ChatGPT conversation with the Chrome extension (or paste a transcript
          manually under Conversations). 2. Select only the helpful messages. 3. Generate
          structured study notes, edit them, and file them under a Subject and Topic.
        </p>
      </div>

      <div className="grid-2">
        <section className="card stack">
          <div className="row-between">
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Recent Notes</h2>
            <Link to="/notes">View all</Link>
          </div>
          {notes.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              No saved notes yet. Capture a conversation or create a manual note.
            </p>
          ) : (
            notes.slice(0, 5).map((note) => (
              <Link
                key={note.id}
                to={`/notes/${note.id}`}
                className="card card-interactive"
                style={{ padding: '0.85rem', textDecoration: 'none', color: 'inherit' }}
              >
                <div className="row-between">
                  <strong>{note.title}</strong>
                  {note.isBookmarked && (
                    <Bookmark size={14} color="var(--warning)" aria-label="Bookmarked" />
                  )}
                </div>
                <div className="row" style={{ marginTop: '0.35rem' }}>
                  {note.subjectName && (
                    <span className="badge badge-accent">{note.subjectName}</span>
                  )}
                  {note.topicName && <span className="badge">{note.topicName}</span>}
                </div>
              </Link>
            ))
          )}
        </section>

        <section className="card stack">
          <div className="row-between">
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Recent Conversations</h2>
            <Link to="/conversations">View all</Link>
          </div>
          {conversations.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', margin: 0 }}>
              No captured conversations yet.
            </p>
          ) : (
            conversations.slice(0, 5).map((conv) => (
              <Link
                key={conv.id}
                to={`/conversations/${conv.id}`}
                className="card card-interactive"
                style={{ padding: '0.85rem', textDecoration: 'none', color: 'inherit' }}
              >
                <div className="row-between">
                  <strong>{conv.title}</strong>
                  <span
                    className={`badge ${conv.status === 'processed' ? 'badge-success' : ''}`}
                  >
                    {conv.status}
                  </span>
                </div>
                <div className="field-hint" style={{ marginTop: '0.25rem' }}>
                  {conv.source} • {conv.messageCount} messages
                </div>
              </Link>
            ))
          )}
        </section>
      </div>

      {subjects.length > 0 && (
        <section className="stack">
          <div className="row-between">
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Subjects</h2>
            <Link to="/subjects">Manage subjects</Link>
          </div>
          <div className="grid-3">
            {subjects.map((subject) => (
              <Link
                key={subject.id}
                to={`/notes?subjectId=${subject.id}`}
                className="card card-interactive"
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <strong>{subject.name}</strong>
                {subject.description && (
                  <p className="field-hint" style={{ margin: '0.35rem 0 0' }}>
                    {subject.description}
                  </p>
                )}
                <div className="row" style={{ marginTop: '0.6rem' }}>
                  <span className="badge">{subject.topicCount ?? 0} topics</span>
                  <span className="badge badge-accent">{subject.noteCount ?? 0} notes</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
