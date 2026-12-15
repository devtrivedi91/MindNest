import { Router } from 'express';
import { LoginSchema, RegisterSchema } from '@alc/shared';
import { z } from 'zod';
import {
  getRefreshCookieOptions,
  REFRESH_COOKIE_NAME,
} from '../config/authentication.js';
import {
  authenticate,
  type AuthenticatedRequest,
} from '../middleware/authenticate.js';
import { authRateLimiter } from '../middleware/rate-limit.js';
import {
  getUserById,
  issueExtensionSession,
  listActiveSessions,
  loginUser,
  registerUser,
  revokeAllUserSessions,
  revokeRefreshToken,
  revokeUserSession,
  rotateRefreshToken,
} from '../services/auth.service.js';

export const authRouter = Router();

authRouter.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const input = RegisterSchema.parse(req.body);
    const session = await registerUser(input, req.get('user-agent')?.slice(0, 500) ?? null);
    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, getRefreshCookieOptions());
    res.status(201).json({
      user: session.user,
      accessToken: session.accessToken,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const input = LoginSchema.parse(req.body);
    const session = await loginUser(input, req.get('user-agent')?.slice(0, 500) ?? null);
    if (input.clientType === 'extension') {
      res.json({
        user: session.user,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      });
      return;
    }

    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, getRefreshCookieOptions());
    res.json({
      user: session.user,
      accessToken: session.accessToken,
    });
  } catch (err) {
    next(err);
  }
});

const RefreshBodySchema = z.object({
  refreshToken: z.string().min(10).optional(),
  clientType: z.enum(['web', 'extension']).optional(),
});

authRouter.post('/refresh', authRateLimiter, async (req, res, next) => {
  try {
    const body = RefreshBodySchema.parse(req.body ?? {});
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const rawToken = body.refreshToken ?? cookieToken;

    if (!rawToken) {
      res.status(401).json({ error: 'Refresh token missing' });
      return;
    }

    const session = await rotateRefreshToken(
      rawToken,
      req.get('user-agent')?.slice(0, 500) ?? null,
    );
    if (body.refreshToken || body.clientType === 'extension') {
      res.json({
        user: session.user,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      });
      return;
    }

    res.cookie(REFRESH_COOKIE_NAME, session.refreshToken, getRefreshCookieOptions());
    res.json({
      user: session.user,
      accessToken: session.accessToken,
    });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', async (req, res, next) => {
  try {
    const body = RefreshBodySchema.safeParse(req.body ?? {});
    const cookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const rawToken = (body.success ? body.data.refreshToken : undefined) ?? cookieToken;
    if (rawToken) {
      await revokeRefreshToken(rawToken);
    }
    res.clearCookie(REFRESH_COOKIE_NAME, {
      path: '/api/auth',
      sameSite: 'lax',
    });
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

authRouter.get('/me', authenticate, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await getUserById(req.userId!);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

const SessionIdSchema = z.string().uuid();

authRouter.get(
  '/sessions',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const sessions = await listActiveSessions(req.userId!, req.sessionId);
      res.json({ sessions });
    } catch (err) {
      next(err);
    }
  },
);

authRouter.delete(
  '/sessions/:id',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const sessionId = SessionIdSchema.parse(req.params.id);
      const revoked = await revokeUserSession(req.userId!, sessionId);
      if (!revoked) {
        res.status(404).json({ error: 'Active session not found.' });
        return;
      }
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

authRouter.delete(
  '/sessions',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      await revokeAllUserSessions(req.userId!);
      res.clearCookie(REFRESH_COOKIE_NAME, {
        path: '/api/auth',
        sameSite: 'lax',
      });
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  },
);

authRouter.post(
  '/extension-token',
  authenticate,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const session = await issueExtensionSession(
        req.userId!,
        req.get('user-agent')?.slice(0, 500) ?? null,
      );
      res.json({
        user: session.user,
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
      });
    } catch (err) {
      next(err);
    }
  },
);
