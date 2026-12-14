import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/environment.js';
import { pool } from './db/pool.js';
import { errorHandler } from './middleware/error-handler.js';
import { apiRateLimiter } from './middleware/rate-limit.js';
import { authRouter } from './routes/auth.routes.js';
import { conversationsRouter } from './routes/conversations.routes.js';
import { notesRouter } from './routes/notes.routes.js';
import { searchRouter } from './routes/search.routes.js';
import { subjectsRouter } from './routes/subjects.routes.js';
import { getAiStatus } from './services/ai.service.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        const allowed = [env.frontendOrigin, env.extensionOrigin].filter(Boolean);
        if (allowed.includes(origin) || origin.startsWith('chrome-extension://')) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '5mb' }));
  app.use(cookieParser());
  app.use('/api', apiRateLimiter);

  app.get('/api/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      const ai = getAiStatus();
      res.json({
        status: 'ok',
        database: 'connected',
        aiConfigured: ai.configured,
        aiProvider: ai.provider,
        aiModel: ai.model,
      });
    } catch {
      res.status(503).json({ status: 'error', database: 'disconnected' });
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api', subjectsRouter);
  app.use('/api/conversations', conversationsRouter);
  app.use('/api/notes', notesRouter);
  app.use('/api/search', searchRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  app.use(errorHandler);
  return app;
}
