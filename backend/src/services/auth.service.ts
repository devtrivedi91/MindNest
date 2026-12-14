import type { LoginInput, RegisterInput, UserDTO } from '@alc/shared';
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
): Promise<AuthSessionResult> {
  const accessToken = signAccessToken({ sub: userRow.id, email: userRow.email });
  const refreshToken = generateOpaqueRefreshToken();
  const tokenHash = hashRefreshToken(refreshToken);
  const expiresAt = new Date(
    Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  );

  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [userRow.id, tokenHash, clientType, expiresAt],
  );

  return {
    user: toUserDTO(userRow),
    accessToken,
    refreshToken,
  };
}

export async function registerUser(input: RegisterInput): Promise<AuthSessionResult> {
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

  return createSession(inserted.rows[0], 'web');
}

export async function loginUser(input: LoginInput): Promise<AuthSessionResult> {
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

  return createSession(user, input.clientType);
}

export async function rotateRefreshToken(rawToken: string): Promise<AuthSessionResult> {
  const tokenHash = hashRefreshToken(rawToken);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const existingRes = await client.query<{
      id: string;
      user_id: string;
      client_type: 'web' | 'extension';
      expires_at: Date;
      revoked_at: Date | null;
    }>(
      `SELECT id, user_id, client_type, expires_at, revoked_at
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

    const accessToken = signAccessToken({ sub: user.id, email: user.email });
    const newRefreshToken = generateOpaqueRefreshToken();
    const newTokenHash = hashRefreshToken(newRefreshToken);
    const expiresAt = new Date(
      Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
    );

    await client.query(
      `INSERT INTO refresh_tokens (user_id, token_hash, client_type, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [user.id, newTokenHash, record.client_type, expiresAt],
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

export async function issueExtensionSession(userId: string): Promise<AuthSessionResult> {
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
  return createSession(user, 'extension');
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
