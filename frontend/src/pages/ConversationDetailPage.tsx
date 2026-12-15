import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bot, Sparkles, UserRound } from 'lucide-react';
import type {
  ConversationDTO,
  GeneratedNoteDraft,
  MessageDTO,
  NoteFormat,
  SaveNoteInput,
  SubjectDTO,
  TopicDTO,
} from '@alc/shared';
import { api } from '../api/client';
import { NoteEditor } from '../components/NoteEditor';
import { RichMarkdown } from '../components/RichMarkdown';

export function ConversationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [conversation, setConversation] = useState<ConversationDTO | null>(null);
  const [messages, setMessages] = useState<MessageDTO[]>([]);
  const [subjects, setSubjects] = useState<SubjectDTO[]>([]);
  const [topics, setTopics] = useState<TopicDTO[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [noteType, setNoteType] = useState<NoteFormat>('detailed');
  const [customInstructions, setCustomInstructions] = useState('');
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<{
    generated: GeneratedNoteDraft;
    sourceMessageIds: string[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let active = true;
    (async () => {
      try {
        const [convRes, msgsRes, subjRes, topicRes] = await Promise.all([
          api.getConversation(id),
          api.getConversationMessages(id),
          api.listSubjects(),
          api.listTopics(),
        ]);
        if (!active) return;
        setConversation(convRes.conversation);
        setMessages(msgsRes.messages);
        setSubjects(subjRes.subjects);
        setTopics(topicRes.topics);
        setSelectedIds(new Set(msgsRes.messages.map((m) => m.id)));
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load chat.');
      }
    })();
    return () => {
      active = false;
    };
  }, [id]);

  const selectedChars = useMemo(
    () =>
      messages
        .filter((m) => selectedIds.has(m.id))
        .reduce((sum, m) => sum + m.content.length, 0),
    [messages, selectedIds],
  );

  const toggleMessage = (msgId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId);
      else next.add(msgId);
      return next;
    });
  };

  const handleGenerate = async () => {
    if (!id || selectedIds.size === 0) return;
    setError(null);
    setGenerating(true);
    try {
      const orderedIds = messages
        .filter((m) => selectedIds.has(m.id))
        .map((m) => m.id);
      const res = await api.generateNote({
        conversationId: id,
        selectedMessageIds: orderedIds,
        noteType,
        customInstructions: customInstructions.trim() || undefined,
      });
      setDraft({
        generated: res.draft,
        sourceMessageIds: res.sourceMessageIds,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI note generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleManualDraftFromSelection = () => {
    const selectedMsgs = messages.filter((m) => selectedIds.has(m.id));
    if (selectedMsgs.length === 0) return;
    setDraft({
      sourceMessageIds: selectedMsgs.map((m) => m.id),
      generated: {
        schemaVersion: 1,
        title: conversation?.title || 'Study Note',
        content: {
          schemaVersion: 1,
          overview: '',
          definitions: [],
          sections: selectedMsgs.map((m, idx) => ({
            heading: `${m.role === 'user' ? 'Question' : 'Explanation'} ${idx + 1}`,
            content: m.content,
            sourceMessageIds: [m.id],
          })),
          codeExamples: [],
          commonMistakes: [],
          troubleshooting: [],
          revisionPoints: [],
          uncertainties: [],
        },
      },
    });
  };

  const handleSaveNote = async (payload: SaveNoteInput) => {
    setSaving(true);
    try {
      const res = await api.saveNote(payload);
      navigate(`/notes/${res.note.id}`);
    } finally {
      setSaving(false);
    }
  };

  if (!conversation && !error) {
    return <p style={{ color: 'var(--text-muted)' }}>Loading conversation...</p>;
  }

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <Link to="/conversations" className="field-hint">
            ← Back to conversations
          </Link>
          <h1 className="page-title" style={{ marginTop: '0.25rem' }}>
            {conversation?.title ?? 'Conversation'}
          </h1>
          {conversation && (
            <div className="row" style={{ marginTop: '0.35rem' }}>
              <span className="badge">{conversation.source}</span>
              <span className="badge">{messages.length} messages</span>
              {conversation.originalUrl && (
                <a
                  href={conversation.originalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open original ChatGPT thread
                </a>
              )}
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          {error}
        </div>
      )}

      {draft ? (
        <div className="stack">
          <div className="row-between">
            <h2 style={{ margin: 0, fontSize: '1.2rem' }}>
              Review & Edit Draft Before Saving
            </h2>
            <button type="button" className="btn btn-sm" onClick={() => setDraft(null)}>
              ← Back to message selection
            </button>
          </div>
          <NoteEditor
            initialTitle={draft.generated.title}
            initialNoteType={noteType}
            initialContent={draft.generated.content}
            sourceConversationId={conversation?.id}
            sourceConversationTitle={conversation?.title}
            sourceMessageIds={draft.sourceMessageIds}
            subjects={subjects}
            topics={topics}
            saving={saving}
            submitLabel="Confirm & Save Note"
            onSave={handleSaveNote}
            onCancel={() => setDraft(null)}
          />
        </div>
      ) : (
        <>
          <section className="card stack">
            <div className="row-between">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.1rem' }}>
                  Select Messages to Turn Into Notes
                </h2>
                <p className="field-hint" style={{ margin: '0.25rem 0 0' }}>
                  Selected: <strong>{selectedIds.size}</strong> of {messages.length} messages (~
                  {selectedChars.toLocaleString()} chars)
                </p>
              </div>

              <div className="row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setSelectedIds(new Set(messages.map((m) => m.id)))}
                >
                  Select all
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    setSelectedIds(
                      new Set(
                        messages
                          .filter((m) => m.role === 'assistant')
                          .map((m) => m.id),
                      ),
                    )
                  }
                >
                  Assistant only
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setSelectedIds(new Set())}
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group" style={{ marginBlockEnd: 0 }}>
                <label className="form-label" htmlFor="gen-format">
                  Note format
                </label>
                <select
                  id="gen-format"
                  className="select"
                  value={noteType}
                  onChange={(e) => setNoteType(e.target.value as NoteFormat)}
                >
                  <option value="detailed">Detailed notes</option>
                  <option value="quick_revision">Quick revision</option>
                  <option value="code_focused">Code-focused</option>
                  <option value="exam_prep">Exam preparation</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              <div className="form-group" style={{ marginBlockEnd: 0 }}>
                <label className="form-label" htmlFor="gen-instructions">
                  Custom instructions (optional)
                </label>
                <input
                  id="gen-instructions"
                  className="input"
                  value={customInstructions}
                  onChange={(e) => setCustomInstructions(e.target.value)}
                  placeholder="e.g., Focus on syntax differences and common bugs"
                />
              </div>
            </div>

            <div className="row">
              <button
                type="button"
                className="btn btn-primary"
                disabled={selectedIds.size === 0 || generating}
                onClick={handleGenerate}
              >
                <Sparkles size={16} aria-hidden="true" />
                <span>
                  {generating ? 'Generating notes...' : 'Generate AI Study Note'}
                </span>
              </button>
              <button
                type="button"
                className="btn"
                disabled={selectedIds.size === 0}
                onClick={handleManualDraftFromSelection}
              >
                Keep Exact Text as Note (No AI Rewrite)
              </button>
            </div>
          </section>

          <section className="conversation-thread" aria-label="Captured messages">
            {messages.map((msg) => {
              const checked = selectedIds.has(msg.id);
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`conversation-message ${isUser ? 'from-user' : 'from-assistant'} ${checked ? 'selected' : ''}`}
                  role="group"
                  aria-label={`${msg.role} message ${msg.sequence}`}
                >
                  <label className="conversation-select-control">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleMessage(msg.id)}
                      aria-label={`Select ${msg.role} message ${msg.sequence}`}
                    />
                  </label>
                  <div className="conversation-message-inner">
                    {!isUser && (
                      <div className="chat-role-icon assistant-icon" aria-hidden="true">
                        <Bot size={17} />
                      </div>
                    )}
                    <div className="conversation-message-body">
                      <div className="chat-message-meta">
                        <span>{isUser ? 'You' : 'ChatGPT'}</span>
                        <span className="field-hint">#{msg.sequence}</span>
                      </div>
                      <div
                        className={
                          isUser
                            ? 'chat-user-bubble markdown-body'
                            : 'chat-assistant-content markdown-body'
                        }
                      >
                        <RichMarkdown>{msg.content}</RichMarkdown>
                      </div>
                    </div>
                    {isUser && (
                      <div className="chat-role-icon user-icon" aria-hidden="true">
                        <UserRound size={17} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}
