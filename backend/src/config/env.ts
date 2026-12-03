import fs from 'fs';
import dotenv from 'dotenv';
import path from 'path';
import { z } from 'zod';

const cwdEnv = path.resolve(process.cwd(), '.env');
const pkgEnv = path.resolve(__dirname, '../../.env');
dotenv.config({ path: fs.existsSync(cwdEnv) ? cwdEnv : pkgEnv });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_URL: z.string().url().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 chars'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().positive().default(7),
  R2_ACCOUNT_ID: z.string().optional().default(''),
  R2_ACCESS_KEY_ID: z.string().optional().default(''),
  R2_SECRET_ACCESS_KEY: z.string().optional().default(''),
  R2_BUCKET_NAME: z.string().optional().default('gossipe-media-private'),
  R2_ENDPOINT: z.string().optional().default(''),
  MEDIA_RETENTION_HOURS: z.coerce.number().positive().default(48),
  MEDIA_MAX_DAILY_UPLOADS_PER_USER: z.coerce.number().int().positive().default(50),
  MEDIA_EDIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  LOCK_COMMUNITY_CREATION: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const isR2Configured = Boolean(
  env.R2_ACCESS_KEY_ID &&
    env.R2_SECRET_ACCESS_KEY &&
    env.R2_BUCKET_NAME &&
    (env.R2_ENDPOINT || env.R2_ACCOUNT_ID)
);

