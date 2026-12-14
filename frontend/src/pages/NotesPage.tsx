import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Bookmark, Trash2 } from 'lucide-react';
import type { NoteDTO, SaveNoteInput, SubjectDTO, TopicDTO } from '@alc/shared';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { emptyNoteContent, NoteEditor } from '../components/NoteEditor';

export function NotesPage({ bookmarkedOnly = false }: { bookmarkedOnly?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const subjectFilter = searchParams.get('subjectId') ?? '';
  const topicFilter = searchParams.get('topicId') ?? '';

  const [notes, setNotes] = useState<NoteDTO[]>([]);
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [topics, setTopics] = useState<TopicDTO[]>([]);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<NoteDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    const [notesRes, subjRes, topicRes] = await Promise.all([
      api.listNotes({
        subjectId: subjectFilter || undefined,
        topicId: topicFilter || undefined,
        bookmarked: bookmarkedOnly ? true : undefined,
      }),
      api.listSubjects(),
      api.listTopics(),
    ]);
    setNotes(notesRes.notes);
    setSubjects(subjRes.subjects);
    setTopics(topicRes.topics);
  };

  useEffect(() => {
    loadAll().catch((err) => setError(err.message));
  }, [subjectFilter, topicFilter, bookmarkedOnly]);

  const toggleBookmark = async (note: NoteDTO) => {
    await api.updateNote(note.id, { isBookmarked: !note.isBookmarked });
    await loadAll();
  };

  const handleCreateManual = async (payload: SaveNoteInput) => {
    setSaving(true);
    try {
      const res = await api.saveNote(payload);
      setCreating(false);
      navigate(`/notes/${res.note.id}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await api.deleteNote(deleteTarget.id);
    setDeleteTarget(null);
    await loadAll();
  };

  const filteredTopics = topics.filter(
    (t) => !subjectFilter || t.subjectId === subjectFilter,
  );

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {bookmarkedOnly ? 'Bookmarked Notes' : 'Study Notes'}
          </h1>
          <p className="page-subtitle">
            {bookmarkedOnly
              ? 'Important notes pinned for quick revision.'
              : 'Structured study material organized by subjects and topics.'}
          </p>
        </div>
        {!bookmarkedOnly && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => setCreating((prev) => !prev)}
          >
            {creating ? 'Cancel New Note' : 'New Manual Note'}
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {creating && (
        <NoteEditor
          initialTitle=""
          initialSubjectId={subjectFilter || null}
          initialTopicId={topicFilter || null}
          initialNoteType="detailed"
          initialContent={emptyNoteContent()}
          subjects={subjects}
          topics={topics}
          saving={saving}
          submitLabel="Save Note"
          onSave={handleCreateManual}
          onCancel={() => setCreating(false)}
        />
      )}

      {!bookmarkedOnly && (
        <div className="card row">
          <div className="form-group" style={{ marginBlockEnd: 0, minWidth: 200 }}>
            <label className="form-label" htmlFor="filter-subject">
              Filter by subject
            </label>
            <select
              id="filter-subject"
              className="select"
              value={subjectFilter}
              onChange={(e) => {
                const next = new URLSearchParams();
                if (e.target.value) next.set('subjectId', e.target.value);
                setSearchParams(next);
              }}
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBlockEnd: 0, minWidth: 200 }}>
            <label className="form-label" htmlFor="filter-topic">
              Filter by topic
            </label>
            <select
              id="filter-topic"
              className="select"
              value={topicFilter}
              onChange={(e) => {
                const next = new URLSearchParams(searchParams);
                if (e.target.value) next.set('topicId', e.target.value);
                else next.delete('topicId');
                setSearchParams(next);
              }}
            >
              <option value="">All topics</option>
              {filteredTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {notes.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          No notes found matching your current filter.
        </div>
      ) : (
        <div className="stack">
          {notes.map((note) => (
            <div key={note.id} className="card row-between">
              <div>
                <Link
                  to={`/notes/${note.id}`}
                  style={{ fontSize: '1.08rem', fontWeight: 600 }}
                >
                  {note.title}
                </Link>
                {note.content.overview && (
                  <p
                    className="field-hint"
                    style={{ margin: '0.25rem 0 0', maxWidth: 680 }}
                  >
                    {note.content.overview}
                  </p>
                )}
                <div className="row" style={{ marginTop: '0.45rem' }}>
                  {note.subjectName && (
                    <span className="badge badge-accent">{note.subjectName}</span>
                  )}
                  {note.topicName && <span className="badge">{note.topicName}</span>}
                  <span className="badge">{note.noteType}</span>
                  <span className="field-hint">
                    Updated {new Date(note.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>

              <div className="row">
                <button
                  type="button"
                  className="btn btn-sm"
                  aria-label={
                    note.isBookmarked ? 'Remove bookmark' : 'Bookmark note'
                  }
                  onClick={() => toggleBookmark(note)}
                >
                  <Bookmark
                    size={15}
                    color={note.isBookmarked ? 'var(--warning)' : 'currentColor'}
                    fill={note.isBookmarked ? 'var(--warning)' : 'none'}
                  />
                </button>
                <Link to={`/notes/${note.id}`} className="btn btn-sm btn-primary">
                  Open
                </Link>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  aria-label={`Delete ${note.title}`}
                  onClick={() => setDeleteTarget(note)}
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
        title="Delete note?"
        description={`Permanently delete "${deleteTarget?.title ?? ''}"?`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
