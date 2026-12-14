import type { SubjectDTO, SubjectInput, TopicDTO, TopicInput } from '@alc/shared';
import { pool } from '../db/pool.js';
import { HttpError } from '../middleware/error-handler.js';

interface SubjectRow {
  id: string;
  name: string;
  description: string | null;
  topic_count: string;
  note_count: string;
  created_at: Date;
  updated_at: Date;
}

interface TopicRow {
  id: string;
  subject_id: string;
  name: string;
  description: string | null;
  note_count: string;
  created_at: Date;
  updated_at: Date;
}

function toSubjectDTO(row: SubjectRow): SubjectDTO {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    topicCount: Number(row.topic_count ?? 0),
    noteCount: Number(row.note_count ?? 0),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function toTopicDTO(row: TopicRow): TopicDTO {
  return {
    id: row.id,
    subjectId: row.subject_id,
    name: row.name,
    description: row.description,
    noteCount: Number(row.note_count ?? 0),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export async function listSubjects(userId: string): Promise<SubjectDTO[]> {
  const res = await pool.query<SubjectRow>(
    `SELECT s.id, s.name, s.description, s.created_at, s.updated_at,
            COUNT(DISTINCT t.id)::text AS topic_count,
            COUNT(DISTINCT n.id)::text AS note_count
     FROM subjects s
     LEFT JOIN topics t ON t.subject_id = s.id AND t.user_id = s.user_id
     LEFT JOIN notes n ON n.subject_id = s.id AND n.user_id = s.user_id
     WHERE s.user_id = $1
     GROUP BY s.id
     ORDER BY s.name ASC`,
    [userId],
  );
  return res.rows.map(toSubjectDTO);
}

export async function createSubject(
  userId: string,
  input: SubjectInput,
): Promise<SubjectDTO> {
  const res = await pool.query<SubjectRow>(
    `INSERT INTO subjects (user_id, name, description)
     VALUES ($1, $2, $3)
     RETURNING id, name, description, created_at, updated_at, '0' AS topic_count, '0' AS note_count`,
    [userId, input.name, input.description ?? null],
  );
  return toSubjectDTO(res.rows[0]);
}

export async function updateSubject(
  userId: string,
  subjectId: string,
  input: SubjectInput,
): Promise<SubjectDTO> {
  const res = await pool.query<SubjectRow>(
    `UPDATE subjects
     SET name = $1, description = $2, updated_at = now()
     WHERE id = $3 AND user_id = $4
     RETURNING id, name, description, created_at, updated_at, '0' AS topic_count, '0' AS note_count`,
    [input.name, input.description ?? null, subjectId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Subject not found.');
  }
  return toSubjectDTO(res.rows[0]);
}

export async function deleteSubject(userId: string, subjectId: string): Promise<void> {
  const res = await pool.query(
    'DELETE FROM subjects WHERE id = $1 AND user_id = $2',
    [subjectId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Subject not found.');
  }
}

export async function listTopics(userId: string, subjectId?: string): Promise<TopicDTO[]> {
  const params: unknown[] = [userId];
  let where = 'WHERE t.user_id = $1';
  if (subjectId) {
    params.push(subjectId);
    where += ` AND t.subject_id = $${params.length}`;
  }

  const res = await pool.query<TopicRow>(
    `SELECT t.id, t.subject_id, t.name, t.description, t.created_at, t.updated_at,
            COUNT(DISTINCT n.id)::text AS note_count
     FROM topics t
     LEFT JOIN notes n ON n.topic_id = t.id AND n.user_id = t.user_id
     ${where}
     GROUP BY t.id
     ORDER BY t.name ASC`,
    params,
  );
  return res.rows.map(toTopicDTO);
}

export async function createTopic(
  userId: string,
  subjectId: string,
  input: TopicInput,
): Promise<TopicDTO> {
  const subjectCheck = await pool.query(
    'SELECT id FROM subjects WHERE id = $1 AND user_id = $2',
    [subjectId, userId],
  );
  if (!subjectCheck.rowCount) {
    throw new HttpError(404, 'Subject not found.');
  }

  const res = await pool.query<TopicRow>(
    `INSERT INTO topics (subject_id, user_id, name, description)
     VALUES ($1, $2, $3, $4)
     RETURNING id, subject_id, name, description, created_at, updated_at, '0' AS note_count`,
    [subjectId, userId, input.name, input.description ?? null],
  );
  return toTopicDTO(res.rows[0]);
}

export async function updateTopic(
  userId: string,
  topicId: string,
  input: TopicInput,
): Promise<TopicDTO> {
  const res = await pool.query<TopicRow>(
    `UPDATE topics
     SET name = $1, description = $2, updated_at = now()
     WHERE id = $3 AND user_id = $4
     RETURNING id, subject_id, name, description, created_at, updated_at, '0' AS note_count`,
    [input.name, input.description ?? null, topicId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Topic not found.');
  }
  return toTopicDTO(res.rows[0]);
}

export async function deleteTopic(userId: string, topicId: string): Promise<void> {
  const res = await pool.query(
    'DELETE FROM topics WHERE id = $1 AND user_id = $2',
    [topicId, userId],
  );
  if (!res.rowCount) {
    throw new HttpError(404, 'Topic not found.');
  }
}
