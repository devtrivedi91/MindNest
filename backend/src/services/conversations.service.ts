import type {
  CaptureConversationInput,
  CapturedMessageInput,
  ConversationDTO,
  ManualImportInput,
  MessageDTO,
} from '@alc/shared';
import { pool } from '../db/pool.js';
import { HttpError } from '../middleware/error-handler.js';

interface ConversationRow {
  id: string;
  title: string;
  source: string;
  external_conversation_id: string | null;
  original_url: string | null;
  captured_at: Date;
  message_count: number;
  note_count?: string;
  status: string;
}

interface MessageRow {
  id: string;
  conversation_id: string;
  external_id: string | null;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sequence: number;
  captured_at: Date;
  content_type: string;
}

export function toConversationDTO(row: ConversationRow): ConversationDTO {
  return {
    id: row.id,
    title: row.title,
    source: row.source,
    externalConversationId: row.external_conversation_id,
    originalUrl: row.original_url,
    capturedAt: row.captured_at.toISOString(),
    messageCount: row.message_count,
    ...(row.note_count !== undefined ? { noteCount: Number(row.note_count) } : {}),
    status: row.status,
  };
}

function toMessageDTO(row: MessageRow): MessageDTO {
  return {
    id: row.id,
    conversationId: row.conversation_id,
    externalId: row.external_id,
    role: row.role,
    content: row.content,
    sequence: row.sequence,
    capturedAt: row.captured_at.toISOString(),
    contentType: row.content_type,
  };
}

export function parseManualTranscript(rawText: string): CapturedMessageInput[] {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const markerRegex = /^(You|User|You said|ChatGPT|ChatGPT said|Assistant|AI)\s*:?\s*$/i;
  const inlineMarkerRegex = /^(You|User|ChatGPT|Assistant)\s*:\s+(.+)$/i;

  const messages: CapturedMessageInput[] = [];
  let currentRole: 'user' | 'assistant' | null = null;
  let buffer: string[] = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content) {
      messages.push({
        role: currentRole ?? 'assistant',
        content,
        sequence: messages.length + 1,
        contentType: 'markdown',
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const standalone = trimmed.match(markerRegex);
    if (standalone) {
      flush();
      const label = standalone[1].toLowerCase();
      currentRole = label.startsWith('you') || label === 'user' ? 'user' : 'assistant';
      continue;
    }

    const inline = line.match(inlineMarkerRegex);
    if (inline && buffer.length === 0) {
      flush();
      const label = inline[1].toLowerCase();
      currentRole = label === 'you' || label === 'user' ? 'user' : 'assistant';
      buffer.push(inline[2]);
      continue;
    }

    buffer.push(line);
  }
  flush();

  if (messages.length === 0 && rawText.trim()) {
    return [
      {
        role: 'assistant',
        content: rawText.trim(),
        sequence: 1,
        contentType: 'markdown',
      },
    ];
  }

  return messages;
}

export async function captureConversation(
  userId: string,
  input: CaptureConversationInput,
): Promise<{ conversation: ConversationDTO; messages: MessageDTO[]; deduplicated: boolean }> {
  const client = await pool.connect();
  const title =
    input.title?.trim() ||
    input.messages[0]?.content.slice(0, 80).replace(/\s+/g, ' ').trim() ||
    'Captured Conversation';
  const originalUrl = input.originalUrl?.trim() || null;
  const externalConversationId = input.externalConversationId?.trim() || null;

  try {
    await client.query('BEGIN');

    let conversationRow: ConversationRow | undefined;
    let deduplicated = false;

    if (externalConversationId) {
      const existingRes = await client.query<ConversationRow>(
        `SELECT id, title, source, external_conversation_id, original_url, captured_at, message_count, status
         FROM conversations
         WHERE user_id = $1 AND source = $2 AND external_conversation_id = $3
         FOR UPDATE`,
        [userId, input.source, externalConversationId],
      );
      conversationRow = existingRes.rows[0];
    }

    if (conversationRow) {
      deduplicated = true;
      const existingMsgsRes = await client.query<MessageRow>(
        `SELECT id, conversation_id, external_id, role, content, sequence, captured_at, content_type
         FROM messages
         WHERE conversation_id = $1 AND user_id = $2
         ORDER BY sequence ASC`,
        [conversationRow.id, userId],
      );

      const byExternal = new Map<string, MessageRow>();
      const bySeq = new Map<number, MessageRow>();
      for (const m of existingMsgsRes.rows) {
        if (m.external_id) byExternal.set(m.external_id, m);
        bySeq.set(m.sequence, m);
      }

      for (const msg of input.messages) {
        const isSyntheticExt = !msg.externalId || msg.externalId.startsWith('msg-');
        const extMatch = msg.externalId ? byExternal.get(msg.externalId) : undefined;
        const seqCandidate = bySeq.get(msg.sequence);
        const canUseSeq =
          seqCandidate &&
          (isSyntheticExt ||
            !seqCandidate.external_id ||
            seqCandidate.external_id.startsWith('msg-'));
        const match = extMatch ?? (canUseSeq ? seqCandidate : undefined);

        if (match) {
          if (
            match.content !== msg.content ||
            match.role !== msg.role ||
            match.sequence !== msg.sequence ||
            (msg.externalId && match.external_id !== msg.externalId)
          ) {
            await client.query(
              `UPDATE messages
               SET role = $1, content = $2, sequence = $3, content_type = $4,
                   external_id = COALESCE($5, external_id)
               WHERE id = $6 AND user_id = $7`,
              [
                msg.role,
                msg.content,
                msg.sequence,
                msg.contentType,
                msg.externalId ?? null,
                match.id,
                userId,
              ],
            );
          }
        } else {
          await client.query(
            `INSERT INTO messages (conversation_id, user_id, external_id, role, content, sequence, content_type)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              conversationRow.id,
              userId,
              msg.externalId ?? null,
              msg.role,
              msg.content,
              msg.sequence,
              msg.contentType,
            ],
          );
        }
      }

      const countRes = await client.query<{ cnt: string }>(
        'SELECT COUNT(*)::text AS cnt FROM messages WHERE conversation_id = $1 AND user_id = $2',
        [conversationRow.id, userId],
      );
      const totalCount = Number(countRes.rows[0].cnt);

      const updatedConvRes = await client.query<ConversationRow>(
        `UPDATE conversations
         SET title = $1, original_url = COALESCE($2, original_url), message_count = $3, captured_at = now()
         WHERE id = $4 AND user_id = $5
         RETURNING id, title, source, external_conversation_id, original_url, captured_at, message_count, status`,
        [title, originalUrl, totalCount, conversationRow.id, userId],
      );
      conversationRow = updatedConvRes.rows[0];
    } else {
      const convRes = await client.query<ConversationRow>(
        `INSERT INTO conversations (user_id, title, source, external_conversation_id, original_url, message_count, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'captured')
         RETURNING id, title, source, external_conversation_id, original_url, captured_at, message_count, status`,
        [
          userId,
          title,
          input.source,
          externalConversationId,
          originalUrl,
          input.messages.length,
        ],
      );
      conversationRow = convRes.rows[0];

      for (const msg of input.messages) {
        await client.query(
          `INSERT INTO messages (conversation_id, user_id, external_id, role, content, sequence, content_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            conversationRow.id,
            userId,
            msg.externalId ?? null,
            msg.role,
            msg.content,
            msg.sequence,
            msg.contentType,
          ],
        );
      }
    }

    await client.query(
      `INSERT INTO capture_jobs (user_id, conversation_id, status, completed_at)
       VALUES ($1, $2, 'completed', now())`,
      [userId, conversationRow.id],
    );

    const finalMsgs = await client.query<MessageRow>(
      `SELECT id, conversation_id, external_id, role, content, sequence, captured_at, content_type
       FROM messages
       WHERE conversation_id = $1 AND user_id = $2
       ORDER BY sequence ASC`,
      [conversationRow.id, userId],
    );

    await client.query('COMMIT');
    return {
      conversation: toConversationDTO(conversationRow),
      messages: finalMsgs.rows.map(toMessageDTO),
      deduplicated,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function importManualConversation(
  userId: string,
  input: ManualImportInput,
): Promise<{ conversation: ConversationDTO; messages: MessageDTO[] }> {
  const messages = parseManualTranscript(input.rawText);
  const result = await captureConversation(userId, {
    title: input.title,
    source: 'manual_import',
    captureMode: 'manual',
    messages,
  });
  return {
    conversation: result.conversation,
    messages: result.messages,
  };
}

export async function listConversations(userId: string): Promise<ConversationDTO[]> {
  const res = await pool.query<ConversationRow>(
    `SELECT c.id, c.title, c.source, c.external_conversation_id, c.original_url,
            c.captured_at, c.message_count, c.status,
            COUNT(DISTINCT n.id)::text AS note_count
     FROM conversations c
     LEFT JOIN notes n ON n.source_conversation_id = c.id AND n.user_id = c.user_id
     WHERE c.user_id = $1
     GROUP BY c.id
     ORDER BY c.captured_at DESC`,
    [userId],
  );
  return res.rows.map(toConversationDTO);
}

export async function getConversation(
  userId: string,
  conversationId: string,
): Promise<ConversationDTO> {
  const res = await pool.query<ConversationRow>(
    `SELECT c.id, c.title, c.source, c.external_conversation_id, c.original_url,
            c.captured_at, c.message_count, c.status,
            COUNT(DISTINCT n.id)::text AS note_count
     FROM conversations c
     LEFT JOIN notes n ON n.source_conversation_id = c.id AND n.user_id = c.user_id
     WHERE c.id = $1 AND c.user_id = $2
     GROUP BY c.id`,
    [conversationId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Conversation not found.');
  }
  return toConversationDTO(res.rows[0]);
}

export async function getConversationMessages(
  userId: string,
  conversationId: string,
): Promise<MessageDTO[]> {
  await getConversation(userId, conversationId);
  const res = await pool.query<MessageRow>(
    `SELECT id, conversation_id, external_id, role, content, sequence, captured_at, content_type
     FROM messages
     WHERE conversation_id = $1 AND user_id = $2
     ORDER BY sequence ASC`,
    [conversationId, userId],
  );
  return res.rows.map(toMessageDTO);
}

export async function deleteConversation(
  userId: string,
  conversationId: string,
): Promise<void> {
  const res = await pool.query(
    'DELETE FROM conversations WHERE id = $1 AND user_id = $2',
    [conversationId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Conversation not found.');
  }
}
