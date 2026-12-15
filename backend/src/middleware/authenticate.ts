import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken, type AccessTokenPayload } from '../config/authentication.js';
import { pool } from '../db/pool.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
  sessionId?: string;
}

export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  let claims: AccessTokenPayload;
  try {
    claims = verifyAccessToken(token);
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
    return;
  }

  try {
    const activeSession = await pool.query(
      `UPDATE refresh_tokens
       SET last_used_at = now()
       WHERE user_id = $1 AND session_id = $2
         AND revoked_at IS NULL AND expires_at > now()
       RETURNING id`,
      [claims.sub, claims.sid],
    );
    if (!activeSession.rowCount) {
      res.status(401).json({ error: 'Session revoked or expired. Please sign in again.' });
      return;
    }
    req.userId = claims.sub;
    req.userEmail = claims.email;
    req.sessionId = claims.sid;
    next();
  } catch (err) {
    next(err);
  }
}
