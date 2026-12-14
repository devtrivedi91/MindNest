import { Router } from 'express';
import { CaptureConversationSchema, ManualImportSchema } from '@alc/shared';
import { z } from 'zod';
import {
  authenticate,
  type AuthenticatedRequest,
} from '../middleware/authenticate.js';
import {
  captureConversation,
  deleteConversation,
  getConversation,
  getConversationMessages,
  importManualConversation,
  listConversations,
} from '../services/conversations.service.js';

const UuidSchema = z.string().uuid();

export const conversationsRouter = Router();
conversationsRouter.use(authenticate);

conversationsRouter.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = CaptureConversationSchema.parse(req.body);
    const result = await captureConversation(req.userId!, input);
    res.status(result.deduplicated ? 200 : 201).json(result);
  } catch (err) {
    next(err);
  }
});

conversationsRouter.post('/manual', async (req: AuthenticatedRequest, res, next) => {
  try {
    const input = ManualImportSchema.parse(req.body);
    const result = await importManualConversation(req.userId!, input);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const conversations = await listConversations(req.userId!);
    res.json({ conversations });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    const conversation = await getConversation(req.userId!, id);
    res.json({ conversation });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.get('/:id/messages', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    const messages = await getConversationMessages(req.userId!, id);
    res.json({ messages });
  } catch (err) {
    next(err);
  }
});

conversationsRouter.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = UuidSchema.parse(req.params.id);
    await deleteConversation(req.userId!, id);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});
