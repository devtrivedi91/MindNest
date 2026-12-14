import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Bookmark, Edit3, Trash2 } from 'lucide-react';
import type { NoteDTO, SaveNoteInput, SubjectDTO, TopicDTO } from '@alc/shared';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { NoteEditor } from '../components/NoteEditor';

export function NoteDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [note, setNote] = useState<NoteDTO | null>(null);
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [topics, setTopics] = useState<TopicDTO[]>([]);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      try {
        const [noteRes, subjRes, topicRes] = await Promise.all([
          api.getNote(id),
          api.listSubjects(),
          api.listTopics(),
        ]);
        if (!active) return;
        setNote(noteRes.note);
        setSubjects(subjRes.subjects);
        setTopics(topicRes.topics);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load note.');
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const handleSave = async (payload: SaveNoteInput) => {
    if (!id) return;
    setSaving(true);
    try {
      const res = await api.updateNote(id, payload);
      setNote(res.note);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBookmark = async () => {
    if (!note) return;
    const res = await api.updateNote(note.id, { isBookmarked: !note.isBookmarked });
    setNote(res.note);
  };

  const handleDelete = async () => {
    if (!note) return;
    await api.deleteNote(note.id);
    navigate('/notes');
  };

  if (error) {
    return (
      <div className="alert alert-error" role="alert">
        {error}
      </div>
    );
  }

  if (!note) {
    return <p style={{ color: 'var(--text-muted)' }}>Loading note...</p>;
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <Link to="/notes" className="field-hint">
            ← Back to notes
          </Link>
          <h1 className="page-title" style={{ marginTop: '0.25rem' }}>
            {note.title}
          </h1>
          <div className="row" style={{ marginTop: '0.4rem' }}>
            {note.subjectName && (
              <span className="badge badge-accent">{note.subjectName}</span>
            )}
            {note.topicName && <span className="badge">{note.topicName}</span>}
            <span className="badge">{note.noteType}</span>
            {note.sourceConversationId && (
              <Link
                to={`/conversations/${note.sourceConversationId}`}
                className="badge"
              >
                Source: {note.sourceConversationTitle || 'View conversation'}
              </Link>
            )}
          </div>
        </div>

        <div className="row">
          <button type="button" className="btn btn-sm" onClick={handleToggleBookmark}>
            <Bookmark
              size={15}
              color={note.isBookmarked ? 'var(--warning)' : 'currentColor'}
              fill={note.isBookmarked ? 'var(--warning)' : 'none'}
            />
            <span>{note.isBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setEditing((prev) => !prev)}
          >
            <Edit3 size={15} aria-hidden="true" />
            <span>{editing ? 'View Mode' : 'Edit Note'}</span>
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={15} aria-hidden="true" />
            <span>Delete</span>
          </button>
        </div>
      </div>

      {editing ? (
        <NoteEditor
          initialTitle={note.title}
          initialSubjectId={note.subjectId}
          initialTopicId={note.topicId}
          initialNoteType={note.noteType}
          initialContent={note.content}
          initialBookmarked={note.isBookmarked}
          sourceConversationId={note.sourceConversationId}
          sourceConversationTitle={note.sourceConversationTitle}
          sourceMessageIds={note.sourceMessageIds}
          subjects={subjects}
          topics={topics}
          saving={saving}
          submitLabel="Save Changes"
          onSave={handleSave}
          onCancel={() => setEditing(false)}
        />
      ) : (
        <article className="card stack markdown-body">
          {note.content.overview && (
            <section>
              <h2>Overview</h2>
              <Markdown remarkPlugins={[remarkGfm]}>{note.content.overview}</Markdown>
            </section>
          )}

          {note.content.definitions.length > 0 && (
            <section>
              <h2>Definitions</h2>
              <ul>
                {note.content.definitions.map((d, i) => (
                  <li key={i}>
                    <strong>{d.term}:</strong> {d.definition}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {note.content.sections.map((s, i) => (
            <section key={i}>
              <h2>{s.heading}</h2>
              <Markdown remarkPlugins={[remarkGfm]}>{s.content}</Markdown>
            </section>
          ))}

          {note.content.codeExamples.length > 0 && (
            <section className="stack">
              <h2>Code Examples</h2>
              {note.content.codeExamples.map((ex, i) => (
                <div key={i} className="card" style={{ background: 'var(--bg)' }}>
                  <span className="badge" style={{ marginBottom: '0.5rem' }}>
                    {ex.language || 'code'}
                  </span>
                  <pre>
                    <code>{ex.code}</code>
                  </pre>
                  {ex.explanation && <p>{ex.explanation}</p>}
                  {ex.expectedOutput && (
                    <div>
                      <strong>Expected output</strong>
                      <pre>
                        <code>{ex.expectedOutput}</code>
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          {note.content.commonMistakes.length > 0 && (
            <section>
              <h2>Common Mistakes</h2>
              <ul>
                {note.content.commonMistakes.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </section>
          )}

          {note.content.troubleshooting.length > 0 && (
            <section>
              <h2>Troubleshooting & Solutions</h2>
              <ul>
                {note.content.troubleshooting.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          {note.content.revisionPoints.length > 0 && (
            <section>
              <h2>Revision Points</h2>
              <ul>
                {note.content.revisionPoints.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </section>
          )}

          {note.content.uncertainties.length > 0 && (
            <section>
              <h2>Uncertainties</h2>
              <ul>
                {note.content.uncertainties.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </section>
          )}
        </article>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="Delete study note?"
        description={`Delete "${note.title}" permanently?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
