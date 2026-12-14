import { useEffect, useState, type FormEvent } from 'react';
import { Trash2 } from 'lucide-react';
import type { SubjectDTO, TopicDTO } from '@alc/shared';
import { api } from '../api/client';
import { ConfirmDialog } from '../components/ConfirmDialog';

export function SubjectsPage() {
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [topics, setTopics] = useState<TopicDTO[]>([]);
  const [subjectName, setSubjectName] = useState('');
  const [subjectDesc, setSubjectDesc] = useState('');
  const [topicInputs, setTopicInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<{
    type: 'subject' | 'topic';
    id: string;
    name: string;
  } | null>(null);

  const loadData = async () => {
    const [subjRes, topicRes] = await Promise.all([api.listSubjects(), api.listTopics()]);
    setSubjects(subjRes.subjects);
    setTopics(topicRes.topics);
  };

  useEffect(() => {
    loadData().catch((err) => setError(err.message));
  }, []);

  const handleCreateSubject = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!subjectName.trim()) return;
    try {
      await api.createSubject({
        name: subjectName.trim(),
        description: subjectDesc.trim() || null,
      });
      setSubjectName('');
      setSubjectDesc('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create subject.');
    }
  };

  const handleCreateTopic = async (e: FormEvent, subjectId: string) => {
    e.preventDefault();
    setError(null);
    const name = (topicInputs[subjectId] ?? '').trim();
    if (!name) return;
    try {
      await api.createTopic(subjectId, { name });
      setTopicInputs((prev) => ({ ...prev, [subjectId]: '' }));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create topic.');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmTarget) return;
    try {
      if (confirmTarget.type === 'subject') {
        await api.deleteSubject(confirmTarget.id);
      } else {
        await api.deleteTopic(confirmTarget.id);
      }
      setConfirmTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item.');
    }
  };

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">Subjects & Topics</h1>
          <p className="page-subtitle">
            Organize your knowledge base into subjects (e.g., Python, SQL) and topics (e.g.,
            Loops, Indexes).
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleCreateSubject} className="card stack">
        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Create Subject</h2>
        <div className="grid-2">
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="subject-name">
              Subject name
            </label>
            <input
              id="subject-name"
              className="input"
              required
              value={subjectName}
              onChange={(e) => setSubjectName(e.target.value)}
              placeholder="e.g., Python Programming"
            />
          </div>
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="subject-desc">
              Description (optional)
            </label>
            <input
              id="subject-desc"
              className="input"
              value={subjectDesc}
              onChange={(e) => setSubjectDesc(e.target.value)}
              placeholder="Language fundamentals, stdlib, debugging"
            />
          </div>
        </div>
        <div>
          <button type="submit" className="btn btn-primary">
            Add Subject
          </button>
        </div>
      </form>

      {subjects.length === 0 ? (
        <div className="card" style={{ color: 'var(--text-muted)' }}>
          No subjects created yet. Add your first subject above.
        </div>
      ) : (
        <div className="stack">
          {subjects.map((subject) => {
            const subjectTopics = topics.filter((t) => t.subjectId === subject.id);
            return (
              <section key={subject.id} className="card stack">
                <div className="row-between">
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.15rem' }}>{subject.name}</h2>
                    {subject.description && (
                      <p className="field-hint" style={{ margin: '0.2rem 0 0' }}>
                        {subject.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      setConfirmTarget({
                        type: 'subject',
                        id: subject.id,
                        name: subject.name,
                      })
                    }
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>Delete subject</span>
                  </button>
                </div>

                <div className="row">
                  {subjectTopics.length === 0 ? (
                    <span className="field-hint">No topics yet.</span>
                  ) : (
                    subjectTopics.map((topic) => (
                      <span key={topic.id} className="badge badge-accent">
                        {topic.name} ({topic.noteCount ?? 0})
                        <button
                          type="button"
                          aria-label={`Delete topic ${topic.name}`}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: '0 2px',
                            color: 'inherit',
                          }}
                          onClick={() =>
                            setConfirmTarget({
                              type: 'topic',
                              id: topic.id,
                              name: topic.name,
                            })
                          }
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => handleCreateTopic(e, subject.id)}
                  className="row"
                  style={{ gap: '0.5rem' }}
                >
                  <label htmlFor={`topic-input-${subject.id}`} className="visually-hidden">
                    New topic for {subject.name}
                  </label>
                  <input
                    id={`topic-input-${subject.id}`}
                    className="input"
                    style={{ maxWidth: 320, minHeight: 38 }}
                    placeholder={`Add topic under ${subject.name}...`}
                    value={topicInputs[subject.id] ?? ''}
                    onChange={(e) =>
                      setTopicInputs((prev) => ({
                        ...prev,
                        [subject.id]: e.target.value,
                      }))
                    }
                  />
                  <button type="submit" className="btn btn-sm" style={{ minHeight: 38 }}>
                    Add Topic
                  </button>
                </form>
              </section>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        title={`Delete ${confirmTarget?.type ?? ''}?`}
        description={`Delete "${confirmTarget?.name ?? ''}"? Associated notes will stay in your library as unassigned.`}
        confirmLabel="Delete"
        destructive
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
