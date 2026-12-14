import { useState, type FormEvent } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Link } from 'react-router-dom';
import type {
  NoteFormat,
  SaveNoteInput,
  StructuredNoteContent,
  SubjectDTO,
  TopicDTO,
} from '@alc/shared';

interface NoteEditorProps {
  initialTitle: string;
  initialSubjectId?: string | null;
  initialTopicId?: string | null;
  initialNoteType: NoteFormat;
  initialContent: StructuredNoteContent;
  initialBookmarked?: boolean;
  sourceConversationId?: string | null;
  sourceConversationTitle?: string | null;
  sourceMessageIds?: string[];
  subjects: SubjectDTO[];
  topics: TopicDTO[];
  saving?: boolean;
  submitLabel?: string;
  onSave: (payload: SaveNoteInput) => Promise<void>;
  onCancel?: () => void;
}

const NOTE_FORMATS: { value: NoteFormat; label: string }[] = [
  { value: 'detailed', label: 'Detailed notes' },
  { value: 'quick_revision', label: 'Quick revision' },
  { value: 'code_focused', label: 'Code-focused' },
  { value: 'exam_prep', label: 'Exam preparation' },
  { value: 'custom', label: 'Custom' },
];

export function emptyNoteContent(): StructuredNoteContent {
  return {
    schemaVersion: 1,
    overview: '',
    definitions: [],
    sections: [{ heading: 'Key Explanation', content: '', sourceMessageIds: [] }],
    codeExamples: [],
    commonMistakes: [],
    troubleshooting: [],
    revisionPoints: [],
    uncertainties: [],
  };
}

export function NoteEditor({
  initialTitle,
  initialSubjectId = null,
  initialTopicId = null,
  initialNoteType,
  initialContent,
  initialBookmarked = false,
  sourceConversationId = null,
  sourceConversationTitle = null,
  sourceMessageIds = [],
  subjects,
  topics,
  saving = false,
  submitLabel = 'Save Note',
  onSave,
  onCancel,
}: NoteEditorProps) {
  const [title, setTitle] = useState(initialTitle);
  const [subjectId, setSubjectId] = useState<string>(initialSubjectId ?? '');
  const [topicId, setTopicId] = useState<string>(initialTopicId ?? '');
  const [noteType, setNoteType] = useState<NoteFormat>(initialNoteType);
  const [isBookmarked, setIsBookmarked] = useState(initialBookmarked);
  const [content, setContent] = useState<StructuredNoteContent>(initialContent);
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [error, setError] = useState<string | null>(null);

  const availableTopics = topics.filter((t) => !subjectId || t.subjectId === subjectId);

  const handleSubjectChange = (nextSubjectId: string) => {
    setSubjectId(nextSubjectId);
    if (topicId && !topics.some((t) => t.id === topicId && t.subjectId === nextSubjectId)) {
      setTopicId('');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Note title is required.');
      return;
    }

    const cleanedSections = content.sections
      .filter((s) => s.heading.trim() && s.content.trim())
      .map((s) => ({ ...s, heading: s.heading.trim(), content: s.content.trim() }));

    const cleanedCode = content.codeExamples
      .filter((c) => c.code.trim())
      .map((c) => ({ ...c, language: c.language.trim() || 'text' }));

    try {
      await onSave({
        title: title.trim(),
        subjectId: subjectId || null,
        topicId: topicId || null,
        sourceConversationId: sourceConversationId || null,
        sourceMessageIds,
        noteType,
        isBookmarked,
        content: {
          ...content,
          overview: content.overview.trim(),
          sections: cleanedSections,
          codeExamples: cleanedCode,
          commonMistakes: content.commonMistakes.map((x) => x.trim()).filter(Boolean),
          troubleshooting: content.troubleshooting.map((x) => x.trim()).filter(Boolean),
          revisionPoints: content.revisionPoints.map((x) => x.trim()).filter(Boolean),
          uncertainties: content.uncertainties.map((x) => x.trim()).filter(Boolean),
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save note.');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="stack">
      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      <div className="card stack">
        <div className="row-between">
          <div className="row">
            <button
              type="button"
              className={`btn btn-sm ${mode === 'edit' ? 'btn-primary' : ''}`}
              onClick={() => setMode('edit')}
            >
              Edit
            </button>
            <button
              type="button"
              className={`btn btn-sm ${mode === 'preview' ? 'btn-primary' : ''}`}
              onClick={() => setMode('preview')}
            >
              Preview
            </button>
          </div>

          <label className="row" style={{ gap: '0.4rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={isBookmarked}
              onChange={(e) => setIsBookmarked(e.target.checked)}
            />
            <span>Bookmark note</span>
          </label>
        </div>

        {sourceConversationId && (
          <div className="alert alert-info">
            Source conversation:{' '}
            <Link to={`/conversations/${sourceConversationId}`}>
              {sourceConversationTitle || sourceConversationId}
            </Link>{' '}
            ({sourceMessageIds.length} linked message{sourceMessageIds.length === 1 ? '' : 's'})
          </div>
        )}

        <div className="form-group" style={{ marginBlockEnd: 0 }}>
          <label className="form-label" htmlFor="note-title">
            Title
          </label>
          <input
            id="note-title"
            name="title"
            className="input"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g., Python For Loops"
          />
        </div>

        <div className="grid-3">
          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="note-subject">
              Subject
            </label>
            <select
              id="note-subject"
              className="select"
              value={subjectId}
              onChange={(e) => handleSubjectChange(e.target.value)}
            >
              <option value="">Unassigned</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="note-topic">
              Topic
            </label>
            <select
              id="note-topic"
              className="select"
              value={topicId}
              onChange={(e) => setTopicId(e.target.value)}
              disabled={!subjectId}
            >
              <option value="">Unassigned</option>
              {availableTopics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="note-format">
              Format
            </label>
            <select
              id="note-format"
              className="select"
              value={noteType}
              onChange={(e) => setNoteType(e.target.value as NoteFormat)}
            >
              {NOTE_FORMATS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {mode === 'preview' ? (
        <div className="card stack markdown-body">
          <h2 style={{ marginTop: 0 }}>{title || 'Untitled Note'}</h2>
          {content.overview && (
            <section>
              <h3>Overview</h3>
              <Markdown remarkPlugins={[remarkGfm]}>{content.overview}</Markdown>
            </section>
          )}

          {content.definitions.length > 0 && (
            <section>
              <h3>Definitions</h3>
              <ul>
                {content.definitions.map((d, idx) => (
                  <li key={idx}>
                    <strong>{d.term}:</strong> {d.definition}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {content.sections.map((s, idx) => (
            <section key={idx}>
              <h3>{s.heading}</h3>
              <Markdown remarkPlugins={[remarkGfm]}>{s.content}</Markdown>
            </section>
          ))}

          {content.codeExamples.length > 0 && (
            <section className="stack">
              <h3>Code Examples</h3>
              {content.codeExamples.map((c, idx) => (
                <div key={idx} className="card" style={{ background: 'var(--bg)' }}>
                  <div className="badge" style={{ marginBottom: '0.5rem' }}>
                    {c.language || 'code'}
                  </div>
                  <pre>
                    <code>{c.code}</code>
                  </pre>
                  {c.explanation && <p>{c.explanation}</p>}
                  {c.expectedOutput && (
                    <div>
                      <strong>Expected output:</strong>
                      <pre>
                        <code>{c.expectedOutput}</code>
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </section>
          )}

          {content.commonMistakes.length > 0 && (
            <section>
              <h3>Common Mistakes</h3>
              <ul>
                {content.commonMistakes.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </section>
          )}

          {content.troubleshooting.length > 0 && (
            <section>
              <h3>Troubleshooting</h3>
              <ul>
                {content.troubleshooting.map((t, i) => (
                  <li key={i}>{t}</li>
                ))}
              </ul>
            </section>
          )}

          {content.revisionPoints.length > 0 && (
            <section>
              <h3>Revision Points</h3>
              <ul>
                {content.revisionPoints.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </section>
          )}

          {content.uncertainties.length > 0 && (
            <section>
              <h3>Uncertainties / Open Questions</h3>
              <ul>
                {content.uncertainties.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      ) : (
        <div className="stack">
          <div className="card form-group" style={{ marginBlockEnd: 0 }}>
            <label className="form-label" htmlFor="note-overview">
              Overview
            </label>
            <textarea
              id="note-overview"
              className="textarea"
              value={content.overview}
              onChange={(e) => setContent({ ...content, overview: e.target.value })}
              placeholder="High-level summary of the concept..."
            />
          </div>

          <div className="card stack">
            <div className="row-between">
              <h3 style={{ margin: 0 }}>Sections</h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setContent({
                    ...content,
                    sections: [
                      ...content.sections,
                      { heading: '', content: '', sourceMessageIds: [] },
                    ],
                  })
                }
              >
                + Add section
              </button>
            </div>
            {content.sections.map((section, idx) => (
              <div
                key={idx}
                className="card stack"
                style={{ background: 'var(--bg)', padding: '1rem' }}
              >
                <div className="row-between">
                  <label className="form-label" htmlFor={`section-h-${idx}`}>
                    Section {idx + 1} heading
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      setContent({
                        ...content,
                        sections: content.sections.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
                <input
                  id={`section-h-${idx}`}
                  className="input"
                  value={section.heading}
                  onChange={(e) => {
                    const next = [...content.sections];
                    next[idx] = { ...next[idx], heading: e.target.value };
                    setContent({ ...content, sections: next });
                  }}
                  placeholder="Section heading"
                />
                <label className="form-label" htmlFor={`section-c-${idx}`}>
                  Markdown content
                </label>
                <textarea
                  id={`section-c-${idx}`}
                  className="textarea"
                  value={section.content}
                  onChange={(e) => {
                    const next = [...content.sections];
                    next[idx] = { ...next[idx], content: e.target.value };
                    setContent({ ...content, sections: next });
                  }}
                  placeholder="Write detailed explanation in Markdown..."
                />
              </div>
            ))}
          </div>

          <div className="card stack">
            <div className="row-between">
              <h3 style={{ margin: 0 }}>Code Examples</h3>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setContent({
                    ...content,
                    codeExamples: [
                      ...content.codeExamples,
                      {
                        language: 'python',
                        code: '',
                        explanation: '',
                        expectedOutput: '',
                        sourceMessageIds: [],
                      },
                    ],
                  })
                }
              >
                + Add code example
              </button>
            </div>
            {content.codeExamples.map((ex, idx) => (
              <div
                key={idx}
                className="card stack"
                style={{ background: 'var(--bg)', padding: '1rem' }}
              >
                <div className="row-between">
                  <label className="form-label" htmlFor={`code-lang-${idx}`}>
                    Language
                  </label>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      setContent({
                        ...content,
                        codeExamples: content.codeExamples.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    Remove
                  </button>
                </div>
                <input
                  id={`code-lang-${idx}`}
                  className="input"
                  value={ex.language}
                  onChange={(e) => {
                    const next = [...content.codeExamples];
                    next[idx] = { ...next[idx], language: e.target.value };
                    setContent({ ...content, codeExamples: next });
                  }}
                />
                <label className="form-label" htmlFor={`code-src-${idx}`}>
                  Code
                </label>
                <textarea
                  id={`code-src-${idx}`}
                  className="textarea"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88rem' }}
                  value={ex.code}
                  onChange={(e) => {
                    const next = [...content.codeExamples];
                    next[idx] = { ...next[idx], code: e.target.value };
                    setContent({ ...content, codeExamples: next });
                  }}
                />
                <label className="form-label" htmlFor={`code-exp-${idx}`}>
                  Explanation
                </label>
                <input
                  id={`code-exp-${idx}`}
                  className="input"
                  value={ex.explanation}
                  onChange={(e) => {
                    const next = [...content.codeExamples];
                    next[idx] = { ...next[idx], explanation: e.target.value };
                    setContent({ ...content, codeExamples: next });
                  }}
                />
                <label className="form-label" htmlFor={`code-out-${idx}`}>
                  Expected output (optional)
                </label>
                <textarea
                  id={`code-out-${idx}`}
                  className="textarea"
                  style={{ minHeight: 70, fontFamily: 'var(--font-mono)' }}
                  value={ex.expectedOutput ?? ''}
                  onChange={(e) => {
                    const next = [...content.codeExamples];
                    next[idx] = { ...next[idx], expectedOutput: e.target.value };
                    setContent({ ...content, codeExamples: next });
                  }}
                />
              </div>
            ))}
          </div>

          <div className="grid-2">
            <div className="card form-group" style={{ marginBlockEnd: 0 }}>
              <label className="form-label" htmlFor="note-mistakes">
                Common mistakes (one per line)
              </label>
              <textarea
                id="note-mistakes"
                className="textarea"
                value={content.commonMistakes.join('\n')}
                onChange={(e) =>
                  setContent({
                    ...content,
                    commonMistakes: e.target.value.split('\n'),
                  })
                }
              />
            </div>

            <div className="card form-group" style={{ marginBlockEnd: 0 }}>
              <label className="form-label" htmlFor="note-revision">
                Key revision points (one per line)
              </label>
              <textarea
                id="note-revision"
                className="textarea"
                value={content.revisionPoints.join('\n')}
                onChange={(e) =>
                  setContent({
                    ...content,
                    revisionPoints: e.target.value.split('\n'),
                  })
                }
              />
            </div>
          </div>
        </div>
      )}

      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
