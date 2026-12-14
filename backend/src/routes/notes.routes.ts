import { Router } from 'express';
import {
  GenerateNoteRequestSchema,
  SaveNoteSchema,
  UpdateNoteSchema,
} from '@alc/shared';
import { z } from 'zod';
import {
  authenticate,
  type AuthenticatedRequest,
} from '../middleware/authenticate.js';
import { aiRateLimiter } from '../middleware/rate-limit.js';
import { generateStructuredNote } from '../services/ai.service.js';
import {
  deleteNote,
  getNoteById,
  listNotes,
  saveNote,
  updateNote,
} from '../services/notes.service.js';

const UuidSchema = z.string().uuid();

export const notesRouter = Router();
notesRouter.use(authenticate);

notesRouter.post(
  '/generate',
  aiRateLimiter,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const input = GenerateNoteRequestSchema.parse(req.body);
      const result = await generateStructuredNote(req.userId!, input);
      res.json(result);
    } catch (err) {
      next(err);
    }
  },
);

notesRouter.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = SaveNoteSchema.parse(req.body);
    const note = await saveNote(req.userId!, input);
    res.status(201).json({ note });
  } catch (err) {
    next(err);
  }
});

notesRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const subjectId = req.query.subjectId
      ? UuidSchema.parse(req.query.subjectId)
      : undefined;
    const topicId = req.query.topicId
      ? UuidSchema.parse(req.query.topicId)
      : undefined;
    const bookmarked =
      req.query.bookmarked === 'true'
        ? true
        : req.query.bookmarked === 'false'
          ? false
          : undefined;

    const notes = await listNotes(req.userId!, { subjectId, topicId, bookmarked });
    res.json({ notes });
  } catch (err) {
    next(err);
  }
});

notesRouter.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    const note = await getNoteById(req.userId!, id);
    res.json({ note });
  } catch (err) {
    next(err);
  }
});

notesRouter.put('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    const input = UpdateNoteSchema.parse(req.body);
    const note = await updateNote(req.userId!, id, input);
    res.json({ note });
  } catch (err) {
    next(err);
  }
});

notesRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    await deleteNote(req.userId!, id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
