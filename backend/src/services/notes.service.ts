import type {
  NoteDTO,
  NoteFormat,
  SaveNoteInput,
  StructuredNoteContent,
  UpdateNoteInput,
} from '@alc/shared';
import { pool } from '../db/pool.js';
import { HttpError } from '../middleware/error-handler.js';

interface NoteRow {
  id: string;
  subject_id: string | null;
  subject_name: string | null;
  topic_id: string | null;
  topic_name: string | null;
  source_conversation_id: string | null;
  source_conversation_title: string | null;
  title: string;
  note_type: NoteFormat;
  content: StructuredNoteContent;
  is_bookmarked: boolean;
  created_at: Date;
  updated_at: Date;
  source_message_ids: string[] | null;
}

export function extractSearchText(content: StructuredNoteContent): string {
  const parts: string[] = [content.overview ?? ''];
  for (const d of content.definitions ?? []) {
    parts.push(d.term, d.definition);
  }
  for (const s of content.sections ?? []) {
    parts.push(s.heading, s.content);
  }
  for (const c of content.codeExamples ?? []) {
    parts.push(c.language, c.code, c.explanation, c.expectedOutput ?? '');
  }
  parts.push(
    ...(content.commonMistakes ?? []),
    ...(content.troubleshooting ?? []),
    ...(content.revisionPoints ?? []),
    ...(content.uncertainties ?? []),
  );
  return parts.filter(Boolean).join('\n');
}

function toNoteDTO(row: NoteRow): NoteDTO {
  return {
    id: row.id,
    subjectId: row.subject_id,
    subjectName: row.subject_name,
    topicId: row.topic_id,
    topicName: row.topic_name,
    sourceConversationId: row.source_conversation_id,
    sourceConversationTitle: row.source_conversation_title,
    sourceMessageIds: row.source_message_ids ?? [],
    title: row.title,
    noteType: row.note_type,
    content: row.content,
    isBookmarked: row.is_bookmarked,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

async function assertReferencesOwnership(
  userId: string,
  refs: {
    subjectId?: string | null;
    topicId?: string | null;
    sourceConversationId?: string | null;
    sourceMessageIds?: string[];
  },
): Promise<void> {
  if (refs.subjectId) {
    const s = await pool.query('SELECT id FROM subjects WHERE id = $1 AND user_id = $2', [
      refs.subjectId,
      userId,
    ]);
    if (!s.rowCount) {
      throw new HttpError(400, 'Referenced subject was not found.');
    }
  }

  if (refs.topicId) {
    const t = await pool.query<{ subject_id: string }>(
      'SELECT subject_id FROM topics WHERE id = $1 AND user_id = $2',
      [refs.topicId, userId],
    );
    if (!t.rowCount) {
      throw new HttpError(400, 'Referenced topic was not found.');
    }
    if (refs.subjectId && t.rows[0].subject_id !== refs.subjectId) {
      throw new HttpError(400, 'Selected topic does not belong to the selected subject.');
    }
  }

  if (refs.sourceConversationId) {
    const c = await pool.query(
      'SELECT id FROM conversations WHERE id = $1 AND user_id = $2',
      [refs.sourceConversationId, userId],
    );
    if (!c.rowCount) {
      throw new HttpError(400, 'Referenced source conversation was not found.');
    }
  }

  if (refs.sourceMessageIds && refs.sourceMessageIds.length > 0) {
    const uniqueIds = [...new Set(refs.sourceMessageIds)];
    const m = await pool.query<{ id: string }>(
      'SELECT id FROM messages WHERE user_id = $1 AND id = ANY($2::uuid[])',
      [userId, uniqueIds],
    );
    if (m.rowCount !== uniqueIds.length) {
      throw new HttpError(400, 'One or more referenced source messages were not found.');
    }
  }
}

const NOTE_SELECT_SQL = `
  SELECT n.id, n.subject_id, s.name AS subject_name,
         n.topic_id, t.name AS topic_name,
         n.source_conversation_id, c.title AS source_conversation_title,
         n.title, n.note_type, n.content, n.is_bookmarked,
         n.created_at, n.updated_at,
         COALESCE(
           ARRAY_AGG(nsm.message_id) FILTER (WHERE nsm.message_id IS NOT NULL),
           ARRAY[]::uuid[]
         ) AS source_message_ids
  FROM notes n
  LEFT JOIN subjects s ON s.id = n.subject_id AND s.user_id = n.user_id
  LEFT JOIN topics t ON t.id = n.topic_id AND t.user_id = n.user_id
  LEFT JOIN conversations c ON c.id = n.source_conversation_id AND c.user_id = n.user_id
  LEFT JOIN note_source_messages nsm ON nsm.note_id = n.id
`;

export async function saveNote(userId: string, input: SaveNoteInput): Promise<NoteDTO> {
  await assertReferencesOwnership(userId, input);

  const searchText = extractSearchText(input.content);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO notes (
         user_id, subject_id, topic_id, source_conversation_id,
         title, note_type, content, search_text, is_bookmarked
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9)
       RETURNING id`,
      [
        userId,
        input.subjectId ?? null,
        input.topicId ?? null,
        input.sourceConversationId ?? null,
        input.title,
        input.noteType,
        JSON.stringify(input.content),
        searchText,
        input.isBookmarked ?? false,
      ],
    );

    const noteId = inserted.rows[0].id;
    const uniqueMsgIds = [...new Set(input.sourceMessageIds ?? [])];
    for (const messageId of uniqueMsgIds) {
      await client.query(
        'INSERT INTO note_source_messages (note_id, message_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [noteId, messageId],
      );
    }

    if (input.sourceConversationId) {
      await client.query(
        `UPDATE conversations SET status = 'processed'
         WHERE id = $1 AND user_id = $2`,
        [input.sourceConversationId, userId],
      );
    }

    await client.query('COMMIT');
    return getNoteById(userId, noteId);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function listNotes(
  userId: string,
  filters?: { subjectId?: string; topicId?: string; bookmarked?: boolean },
): Promise<NoteDTO[]> {
  const params: unknown[] = [userId];
  const conditions: string[] = ['n.user_id = $1'];

  if (filters?.subjectId) {
    params.push(filters.subjectId);
    conditions.push(`n.subject_id = $${params.length}`);
  }
  if (filters?.topicId) {
    params.push(filters.topicId);
    conditions.push(`n.topic_id = $${params.length}`);
  }
  if (filters?.bookmarked !== undefined) {
    params.push(filters.bookmarked);
    conditions.push(`n.is_bookmarked = $${params.length}`);
  }

  const res = await pool.query<NoteRow>(
    `${NOTE_SELECT_SQL}
     WHERE ${conditions.join(' AND ')}
     GROUP BY n.id, s.name, t.name, c.title
     ORDER BY n.updated_at DESC`,
    params,
  );
  return res.rows.map(toNoteDTO);
}

export async function getNoteById(userId: string, noteId: string): Promise<NoteDTO> {
  const res = await pool.query<NoteRow>(
    `${NOTE_SELECT_SQL}
     WHERE n.id = $1 AND n.user_id = $2
     GROUP BY n.id, s.name, t.name, c.title`,
    [noteId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Note not found.');
  }
  return toNoteDTO(res.rows[0]);
}

export async function updateNote(
  userId: string,
  noteId: string,
  input: UpdateNoteInput,
): Promise<NoteDTO> {
  const existing = await getNoteById(userId, noteId);

  const nextSubjectId =
    input.subjectId !== undefined ? input.subjectId : existing.subjectId;
  const nextTopicId =
    input.topicId !== undefined ? input.topicId : existing.topicId;

  await assertReferencesOwnership(userId, {
    subjectId: nextSubjectId,
    topicId: nextTopicId,
    sourceConversationId:
      input.sourceConversationId !== undefined
        ? input.sourceConversationId
        : existing.sourceConversationId,
    sourceMessageIds: input.sourceMessageIds,
  });

  const nextContent = input.content ?? existing.content;
  const searchText = extractSearchText(nextContent);

  await pool.query(
    `UPDATE notes
     SET title = $1,
         subject_id = $2,
         topic_id = $3,
         note_type = $4,
         content = $5::jsonb,
         search_text = $6,
         is_bookmarked = $7,
         updated_at = now()
     WHERE id = $8 AND user_id = $9`,
    [
      input.title ?? existing.title,
      nextSubjectId ?? null,
      nextTopicId ?? null,
      input.noteType ?? existing.noteType,
      JSON.stringify(nextContent),
      searchText,
      input.isBookmarked ?? existing.isBookmarked,
      noteId,
      userId,
    ],
  );

  return getNoteById(userId, noteId);
}

export async function deleteNote(userId: string, noteId: string): Promise<void> {
  const res = await pool.query(
    'DELETE FROM notes WHERE id = $1 AND user_id = $2',
    [noteId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Note not found.');
  }
}
