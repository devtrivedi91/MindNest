import { randomUUID } from 'node:crypto';
import type { LoginInput, RegisterInput, UserDTO } from '@alc/shared';
import type { SessionDTO } from '@alc/shared';
import {
  generateOpaqueRefreshToken,
  hashPassword,
  hashRefreshToken,
  signAccessToken,
  verifyPassword,
} from '../config/authentication.js';
import { env } from '../config/environment.js';
import { pool } from '../db/pool.js';
import { HttpError } from '../middleware/error-handler.js';

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  display_name: string | null;
  created_at: Date;
}

export interface AuthSessionResult {
  user: UserDTO;
  accessToken: string;
  refreshToken: string;
}

interface SessionRow {
  id: string;
  client_type: 'web' | 'extension';
  user_agent: string | null;
  created_at: Date;
  last_used_at: Date;
  expires_at: Date;
}

function toUserDTO(row: UserRow): UserDTO {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    createdAt: row.created_at.toISOString(),
  };
}

async function createSession(
  userRow: UserRow,
  clientType: 'web' | 'extension',
  userAgent: string | null = null,
): Promise<AuthSessionResult> {
  const sessionId = randomUUID();
  const accessToken = signAccessToken({
    sub: userRow.id,
    email: userRow.email,
    sid: sessionId,
  });
  const refreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(
    Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  );

  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at, session_id, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userRow.id, tokenHash, clientType, expiresAt, sessionId, userAgent],
  );

  return {
    user: toUserDTO(userRow),
    accessToken,
    refreshToken,
  };
}

export async function registerUser(
  input: RegisterInput,
  userAgent: string | null = null,
): Promise<AuthSessionResult> {
  const email = input.email.toLowerCase();
  const existing = await pool.query<{ id: string }>(
    'SELECT id FROM users WHERE email = $1',
    [email],
  );
  if (existing.rowCount && existing.rowCount > 0) {
    throw new HttpError(409, 'An account with this email already exists.');
  }

  const passwordHash = await hashPassword(input.password);
  const inserted = await pool.query<UserRow>(
    `INSERT INTO users (email, password_hash, display_name)
     VALUES ($1, $2, $3)
     RETURNING id, email, password_hash, display_name, created_at`,
    [email, passwordHash, input.displayName ?? null],
  );

  return createSession(inserted.rows[0], 'web', userAgent);
}

export async function loginUser(
  input: LoginInput,
  userAgent: string | null = null,
): Promise<AuthSessionResult> {
  const email = input.email.toLowerCase();
  const res = await pool.query<UserRow>(
    `SELECT id, email, password_hash, display_name, created_at
     FROM users
     WHERE email = $1`,
    [email],
  );

  const user = res.rows[0];
  if (!user || !(await verifyPassword(user.password_hash, input.password))) {
    throw new HttpError(401, 'Invalid email or password.');
  }

  return createSession(user, input.clientType, userAgent);
}

export async function rotateRefreshToken(
  rawToken: string,
  userAgent: string | null = null,
): Promise<AuthSessionResult> {
  const tokenHash = hashRefreshToken(rawToken);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existingRes = await client.query<{
      id: string;
      user_id: string;
      client_type: 'web' | 'extension';
      session_id: string;
      user_agent: string | null;
      expires_at: Date;
      revoked_at: Date | null;
    }>(
      `SELECT id, user_id, client_type, session_id, user_agent, expires_at, revoked_at
       FROM refresh_tokens
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash],
    );

    const record = existingRes.rows[0];
    if (!record || record.revoked_at !== null || record.expires_at.getTime() <= Date.now()) {
      await client.query('ROLLBACK');
      throw new HttpError(401, 'Session expired or revoked. Please sign in again.');
    }

    await client.query(
      'UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1',
      [record.id],
    );

    const userRes = await client.query<UserRow>(
      `SELECT id, email, password_hash, display_name, created_at
       FROM users
       WHERE id = $1`,
      [record.user_id],
    );

    const user = userRes.rows[0];
    if (!user) {
      await client.query('ROLLBACK');
      throw new HttpError(401, 'User account not found.');
    }

    const accessToken = signAccessToken({
      sub: user.id,
      email: user.email,
      sid: record.session_id,
    });
    const newRefreshToken = generateOpaqueRefreshToken();
    const newTokenHash = hashRefreshToken(newRefreshToken);
    const expiresAt = new Date(
      Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at, session_id, user_agent, last_used_at)
       VALUES ($1, $2, $3, $4, $5, $6, now())`,
      [
        user.id,
        newTokenHash,
        record.client_type,
        expiresAt,
        record.session_id,
        userAgent ?? record.user_agent,
      ],
    );

    await client.query('COMMIT');
    return {
      user: toUserDTO(user),
      accessToken,
      refreshToken: newRefreshToken,
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function issueExtensionSession(
  userId: string,
  userAgent: string | null = null,
): Promise<AuthSessionResult> {
  const userRes = await pool.query<UserRow>(
    `SELECT id, email, password_hash, display_name, created_at
     FROM users
     WHERE id = $1`,
    [userId],
  );
  const user = userRes.rows[0];
  if (!user) {
    throw new HttpError(401, 'User account not found.');
  }
  return createSession(user, 'extension', userAgent);
}

export async function listActiveSessions(
  userId: string,
  currentSessionId: string | undefined,
): Promise<SessionDTO[]> {
  const result = await pool.query<SessionRow>(
    `SELECT session_id AS id, client_type, user_agent,
            MIN(created_at) AS created_at,
            MAX(last_used_at) AS last_used_at,
            MAX(expires_at) AS expires_at
     FROM refresh_tokens
     WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
     GROUP BY session_id, client_type, user_agent
     ORDER BY MAX(last_used_at) DESC`,
    [userId],
  );

  return result.rows.map((row) => ({
    id: row.id,
    clientType: row.client_type,
    userAgent: row.user_agent,
    createdAt: row.created_at.toISOString(),
    lastUsedAt: row.last_used_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
    isCurrent: row.id === currentSessionId,
  }));
}

export async function revokeUserSession(userId: string, sessionId: string): Promise<boolean> {
  const result = await pool.query(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE user_id = $1 AND session_id = $2
       AND revoked_at IS NULL AND expires_at > now()`,
    [userId, sessionId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function revokeAllUserSessions(userId: string): Promise<void> {
  await pool.query(
    `UPDATE refresh_tokens
     SET revoked_at = now()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId],
  );
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  const tokenHash = hashRefreshToken(rawToken);
  await pool.query(
    'UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
    [tokenHash],
  );
}

export async function getUserById(userId: string): Promise<UserDTO> {
  const res = await pool.query<UserRow>(
    `SELECT id, email, password_hash, display_name, created_at
     FROM users
     WHERE id = $1`,
    [userId],
  );
  const user = res.rows[0];
  if (!user) {
    throw new HttpError(404, 'User not found.');
  }
  return toUserDTO(user);
}
