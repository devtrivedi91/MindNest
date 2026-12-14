import rateLimit from 'express-rate-limit';
import { env } from '../config/environment.js';

const isTest = env.nodeEnv === 'test';

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isTest ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts, please try again later.' },
});

export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTest ? 1000 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI generation rate limit reached, please wait a moment.' },
});

export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: isTest ? 2000 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please slow down.' },
});
