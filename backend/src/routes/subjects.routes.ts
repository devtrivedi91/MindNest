import { Router } from 'express';
import { SubjectInputSchema, TopicInputSchema } from '@alc/shared';
import { z } from 'zod';
import {
  authenticate,
  type AuthenticatedRequest,
} from '../middleware/authenticate.js';
import {
  createSubject,
  createTopic,
  deleteSubject,
  deleteTopic,
  listSubjects,
  listTopics,
  updateSubject,
  updateTopic,
} from '../services/subjects.service.js';

const UuidSchema = z.string().uuid();

export const subjectsRouter = Router();
subjectsRouter.use(authenticate);

subjectsRouter.get('/subjects', async (req: AuthenticatedRequest, res, next) => {
  try {
    const subjects = await listSubjects(req.userId!);
    res.json({ subjects });
  } catch (err) {
    next(err);
  }
});

subjectsRouter.post('/subjects', async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = SubjectInputSchema.parse(req.body);
    const subject = await createSubject(req.userId!, input);
    res.status(201).json({ subject });
  } catch (err) {
    next(err);
  }
});

subjectsRouter.put('/subjects/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    const input = SubjectInputSchema.parse(req.body);
    const subject = await updateSubject(req.userId!, id, input);
    res.json({ subject });
  } catch (err) {
    next(err);
  }
});

subjectsRouter.delete('/subjects/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    await deleteSubject(req.userId!, id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

subjectsRouter.get('/topics', async (req: AuthenticatedRequest, res, next) => {
  try {
    const subjectId = req.query.subjectId
      ? UuidSchema.parse(req.query.subjectId)
      : undefined;
    const topics = await listTopics(req.userId!, subjectId);
    res.json({ topics });
  } catch (err) {
    next(err);
  }
});

subjectsRouter.get(
  '/subjects/:id/topics',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const subjectId = UuidSchema.parse(req.params.id);
      const topics = await listTopics(req.userId!, subjectId);
      res.json({ topics });
    } catch (err) {
      next(err);
    }
  },
);

subjectsRouter.post(
  '/subjects/:id/topics',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const subjectId = UuidSchema.parse(req.params.id);
      const input = TopicInputSchema.parse(req.body);
      const topic = await createTopic(req.userId!, subjectId, input);
      res.status(201).json({ topic });
    } catch (err) {
      next(err);
    }
  },
);

subjectsRouter.put('/topics/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    const input = TopicInputSchema.parse(req.body);
    const topic = await updateTopic(req.userId!, id, input);
    res.json({ topic });
  } catch (err) {
    next(err);
  }
});

subjectsRouter.delete('/topics/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    await deleteTopic(req.userId!, id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
