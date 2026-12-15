import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import argon2 from 'argon2';
import type { CookieOptions } from 'express';
import { env } from './environment.js';

export const REFRESH_COOKIE_NAME = 'alc_refresh_token';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  sid: string;
}

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function signAccessToken(payload: AccessTokenPayload): string {
  return jwt.sign(
    { email: payload.email, sid: payload.sid },
    env.jwtSigningSecret,
    {
      subject: payload.sub,
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      expiresIn: `${env.accessTokenTtlMinutes}m`,
      algorithm: 'HS256',
    },
  );
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.jwtSigningSecret, {
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
    algorithms: ['HS256'],
  });

  if (
    typeof decoded === 'string' ||
    !decoded.sub ||
    typeof decoded.email !== 'string' ||
    typeof decoded.sid !== 'string'
  ) {
    throw new Error('Invalid access token claims');
  }

  return {
    sub: decoded.sub,
    email: decoded.email,
    sid: decoded.sid,
  };
}

export function generateOpaqueRefreshToken(): string {
  return crypto.randomBytes(48).toString('base64url');
}

export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getRefreshCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  };
}
