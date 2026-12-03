import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { env, isR2Configured } from './env';

const LOCAL_FALLBACK_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'gossipe-r2-dev')
  : path.resolve(process.cwd(), '.r2-local-dev');

const r2Client = isR2Configured
  ? new S3Client({
      region: 'auto',
      endpoint: env.R2_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: env.R2_ACCESS_KEY_ID,
        secretAccessKey: env.R2_SECRET_ACCESS_KEY,
      },
    })
  : null;

export interface ObjectStorageAdapter {
  isRemote: boolean;
  getPresignedUploadUrl(params: {
    key: string;
    mimeType: string;
    contentLength: number;
    expiresInSeconds?: number;
  }): Promise<string>;
  getPresignedDownloadUrl(params: {
    key: string;
    expiresInSeconds?: number;
    disposition?: 'inline' | 'attachment';
    filename?: string;
  }): Promise<string>;
  headObject(key: string): Promise<{ exists: boolean; contentLength?: number; contentType?: string }>;
  getHeaderBytes(key: string, byteCount?: number): Promise<Buffer | null>;
  putBuffer(key: string, buffer: Buffer, mimeType: string): Promise<void>;
  deleteObject(key: string): Promise<void>;
  getLocalFilePath(key: string): string;
}

function sanitizeLocalPath(key: string): string {
  const safeKey = key.replace(/[^a-zA-Z0-9._/-]/g, '_');
  const resolved = path.resolve(LOCAL_FALLBACK_DIR, safeKey);
  if (!resolved.startsWith(LOCAL_FALLBACK_DIR)) {
    throw new Error('Invalid storage key path');
  }
  return resolved;
}

export const objectStorage: ObjectStorageAdapter = {
  isRemote: isR2Configured,

  async getPresignedUploadUrl({ key, mimeType, contentLength, expiresInSeconds = 300 }) {
    if (r2Client) {
      const command = new PutObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: key,
        ContentType: mimeType,
        ContentLength: contentLength,
        CacheControl: 'private, no-store, max-age=0',
      });
      return getSignedUrl(r2Client, command, { expiresIn: expiresInSeconds });
    }
    return `/api/media/local-upload/${encodeURIComponent(key)}`;
  },

  async getPresignedDownloadUrl({
    key,
    expiresInSeconds = 120,
    disposition = 'inline',
    filename,
  }) {
    if (r2Client) {
      const safeFilename = filename ? filename.replace(/["\r\n]/g, '_') : 'file';
      const contentDisposition =
        disposition === 'attachment'
          ? `attachment; filename="${safeFilename}"`
          : `inline; filename="${safeFilename}"`;
      const command = new GetObjectCommand({
        Bucket: env.R2_BUCKET_NAME,
        Key: key,
        ResponseCacheControl: 'private, no-store, max-age=0',
        ResponseContentDisposition: contentDisposition,
      });
      return getSignedUrl(r2Client, command, { expiresIn: expiresInSeconds });
    }
    return `/api/media/local-download/${encodeURIComponent(key)}?disposition=${disposition}`;
  },

  async headObject(key: string) {
    if (r2Client) {
      try {
        const res = await r2Client.send(
          new HeadObjectCommand({ Bucket: env.R2_BUCKET_NAME, Key: key })
        );
        return {
          exists: true,
          contentLength: res.ContentLength,
          contentType: res.ContentType,
        };
      } catch {
        return { exists: false };
      }
    }
    try {
      const stat = await fs.stat(sanitizeLocalPath(key));
      return { exists: true, contentLength: stat.size };
    } catch {
      return { exists: false };
    }
  },

  async getHeaderBytes(key: string, byteCount = 64) {
    if (r2Client) {
      try {
        const res = await r2Client.send(
          new GetObjectCommand({
            Bucket: env.R2_BUCKET_NAME,
            Key: key,
            Range: `bytes=0-${byteCount - 1}`,
          })
        );
        if (!res.Body) return null;
        const chunks: Uint8Array[] = [];
        for await (const chunk of res.Body as AsyncIterable<Uint8Array>) {
          chunks.push(chunk);
        }
        return Buffer.concat(chunks);
      } catch {
        return null;
      }
    }
    try {
      const file = await fs.open(sanitizeLocalPath(key), 'r');
      try {
        const buf = Buffer.alloc(byteCount);
        const { bytesRead } = await file.read(buf, 0, byteCount, 0);
        return buf.subarray(0, bytesRead);
      } finally {
        await file.close();
      }
    } catch {
      return null;
    }
  },

  async putBuffer(key: string, buffer: Buffer, mimeType: string) {
    if (r2Client) {
      await r2Client.send(
        new PutObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
          Body: buffer,
          ContentType: mimeType,
          CacheControl: 'private, no-store, max-age=0',
        })
      );
      return;
    }
    const target = sanitizeLocalPath(key);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, buffer);
  },

  async deleteObject(key: string) {
    if (r2Client) {
      await r2Client.send(
        new DeleteObjectCommand({
          Bucket: env.R2_BUCKET_NAME,
          Key: key,
        })
      );
      return;
    }
    try {
      await fs.unlink(sanitizeLocalPath(key));
    } catch (err: unknown) {
      if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
        throw err;
      }
    }
  },

  getLocalFilePath(key: string) {
    return sanitizeLocalPath(key);
  },
};

