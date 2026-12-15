import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const EnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  JWT_SIGNING_SECRET: z.string().min(32),
  JWT_ISSUER: z.string().min(1).default('ai-learning-companion'),
  JWT_AUDIENCE: z.string().min(1).default('ai-learning-companion-client'),
  ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  FRONTEND_ORIGIN: z.string().default('http://localhost:5173'),
  EXTENSION_ORIGIN: z.string().optional().default(''),
  AI_PROVIDER: z.enum(['ollama', 'openai', 'gemini']).default('ollama'),
  OLLAMA_BASE_URL: z.string().default('http://localhost:11434/v1'),
  OLLAMA_MODEL: z.string().default('llama3.2'),
  OPENAI_API_KEY: z.string().optional().default(''),
  OPENAI_BASE_URL: z.string().optional().default(''),
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().default('gemini-3.5-flash-lite'),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = {
  port: parsed.data.PORT,
  nodeEnv: parsed.data.NODE_ENV,
  databaseUrl: parsed.data.DATABASE_URL,
  jwtSigningSecret: parsed.data.JWT_SIGNING_SECRET,
  jwtIssuer: parsed.data.JWT_ISSUER,
  jwtAudience: parsed.data.JWT_AUDIENCE,
  accessTokenTtlMinutes: parsed.data.ACCESS_TOKEN_TTL_MINUTES,
  refreshTokenTtlDays: parsed.data.REFRESH_TOKEN_TTL_DAYS,
  frontendOrigin: parsed.data.FRONTEND_ORIGIN,
  extensionOrigin: parsed.data.EXTENSION_ORIGIN,
  aiProvider: parsed.data.AI_PROVIDER,
  ollamaBaseUrl: parsed.data.OLLAMA_BASE_URL,
  ollamaModel: parsed.data.OLLAMA_MODEL,
  openaiApiKey: parsed.data.OPENAI_API_KEY,
  openaiBaseUrl: parsed.data.OPENAI_BASE_URL,
  openaiModel: parsed.data.OPENAI_MODEL,
  geminiApiKey: parsed.data.GEMINI_API_KEY,
  geminiModel: parsed.data.GEMINI_MODEL,
};
