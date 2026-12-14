import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../config/authentication.js';

export interface AuthenticatedRequest extends Request {
  userId?: string;
  userEmail?: string;
}

export function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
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

  try {
    const claims = verifyAccessToken(token);
    req.userId = claims.sub;
    req.userEmail = claims.email;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}
