import { Router } from 'express';
import { z } from 'zod';
import type { SearchResultDTO } from '@alc/shared';
import { pool } from '../db/pool.js';
import {
  authenticate,
  type AuthenticatedRequest,
} from '../middleware/authenticate.js';
import { toConversationDTO } from '../services/conversations.service.js';

export const searchRouter = Router();
searchRouter.use(authenticate);

const SearchQuerySchema = z.object({
  q: z.string().trim().min(1).max(200),
});

searchRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { q } = SearchQuerySchema.parse(req.query);
    const userId = req.userId!;
    const likePattern = `%${q}%`;

    const [notesRes, convRes, subjRes, topicRes] = await Promise.all([
      pool.query(
        `SELECT n.id, n.subject_id, s.name AS subject_name,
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
         WHERE n.user_id = $1
           AND (
             to_tsvector('english', n.title || ' ' || n.search_text) @@ plainto_tsquery('english', $2)
             OR n.title ILIKE $3
             OR n.search_text ILIKE $3
             OR COALESCE(s.name, '') ILIKE $3
             OR COALESCE(t.name, '') ILIKE $3
           )
         GROUP BY n.id, s.name, t.name, c.title
         ORDER BY n.updated_at DESC
         LIMIT 25`,
        [userId, q, likePattern],
      ),
      pool.query(
        `SELECT id, title, source, external_conversation_id, original_url,
                captured_at, message_count, status
         FROM conversations
         WHERE user_id = $1
           AND (
             to_tsvector('english', title) @@ plainto_tsquery('english', $2)
             OR title ILIKE $3
           )
         ORDER BY captured_at DESC
         LIMIT 20`,
        [userId, q, likePattern],
      ),
      pool.query(
        `SELECT id, name, description, created_at, updated_at
         FROM subjects
         WHERE user_id = $1 AND (name ILIKE $2 OR COALESCE(description, '') ILIKE $2)
         ORDER BY name ASC
         LIMIT 20`,
        [userId, likePattern],
      ),
      pool.query(
        `SELECT id, subject_id, name, description, created_at, updated_at
         FROM topics
         WHERE user_id = $1 AND (name ILIKE $2 OR COALESCE(description, '') ILIKE $2)
         ORDER BY name ASC
         LIMIT 20`,
        [userId, likePattern],
      ),
    ]);

    const result: SearchResultDTO = {
      notes: notesRes.rows.map((row) => ({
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
      })),
      conversations: convRes.rows.map(toConversationDTO),
      subjects: subjRes.rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      })),
      topics: topicRes.rows.map((row) => ({
        id: row.id,
        subjectId: row.subject_id,
        name: row.name,
        description: row.description,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      })),
    };

    res.json(result);
  } catch (err) {
    next(err);
  }
});
