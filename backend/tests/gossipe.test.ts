import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/gossipe_test';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_key_that_is_at_least_32_characters_long';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_key_that_is_at_least_32_characters_long';
process.env.CLIENT_URL = 'http://localhost:5173';

import { generateAliasCandidate, generateAliasOptions } from '../src/utils/alias';
import {
  generateInvitationCode,
  normalizeInvitationCode,
  sha256,
} from '../src/utils/crypto';
import { createApp } from '../src/app';
import { objectStorage } from '../src/config/r2';
import { prisma } from '../src/config/prisma';
import { runMediaExpirySweep } from '../src/workers/mediaExpiry';
import { consumeViewOnceMedia } from '../src/modules/media/media.service';

describe('Gossipe Core Utilities & Security', () => {
  it('generates unique invitation codes and hashes them deterministically', () => {
    const invite = generateInvitationCode();
    assert.match(invite.raw, /^GOSS-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    assert.equal(invite.hash, sha256(normalizeInvitationCode(invite.raw.toLowerCase())));
    assert.ok(invite.hint.includes('GOSS-••••-'));
  });

  it('generates distinct anonymous alias options', () => {
    const options = generateAliasOptions(3);
    assert.equal(options.length, 3);
    const names = new Set(options.map((o) => o.displayName));
    assert.equal(names.size, 3);
    for (const opt of options) {
      assert.match(opt.displayName, /^[A-Za-z]+_[0-9]{2,3}$/);
      assert.match(opt.avatarColor, /^#[0-9a-f]{6}$/i);
    }
    assert.ok(generateAliasCandidate().displayName);
  });
});

describe('API Auth & Authorization Guards', () => {
  it('returns health status', async () => {
    const app = createApp();
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
  });

  it('rejects unauthenticated requests to protected endpoints', async () => {
    const app = createApp();
    const res = await request(app).get('/api/communities');
    assert.equal(res.status, 401);
  });

  it('validates registration payload (rejects weak password & mismatched confirm)', async () => {
    const app = createApp();
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Danny Rand',
      email: 'danny@college.edu',
      password: 'weak',
      confirmPassword: 'different',
      collegeName: 'Test University',
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  });
});

describe('Media Expiry Worker & View Once Concurrency', () => {
  it('deletes expired objects from storage and marks them DELETED in DB, while retrying failures', async () => {
    const expiredId1 = crypto.randomUUID();
    const expiredId2 = crypto.randomUUID();

    const origFindMany = prisma.media.findMany;
    const origUpdate = prisma.media.update;
    const updateCalls: any[] = [];

    (prisma.media as any).findMany = async () => [
      {
        id: expiredId1,
        storageKey: 'media/expired-1',
        thumbnailKey: 'thumb/expired-1.webp',
        retryCount: 0,
      },
      {
        id: expiredId2,
        storageKey: 'media/expired-2',
        thumbnailKey: null,
        retryCount: 0,
      },
    ];
    (prisma.media as any).update = async (args: any) => {
      updateCalls.push(args);
      return {};
    };

    let delCall = 0;
    const deleteMock = mock.method(objectStorage, 'deleteObject', async () => {
      delCall += 1;
      if (delCall === 3) {
        throw new Error('R2 network timeout');
      }
    });

    try {
      const result = await runMediaExpirySweep();
      assert.deepEqual(result, { processed: 2, deleted: 1, failed: 1 });
      assert.equal(deleteMock.mock.callCount(), 3);
      assert.equal(updateCalls[0].where.id, expiredId1);
      assert.equal(updateCalls[0].data.deletionStatus, 'DELETED');
      assert.equal(updateCalls[1].where.id, expiredId2);
      assert.equal(updateCalls[1].data.deletionStatus, 'FAILED');
    } finally {
      (prisma.media as any).findMany = origFindMany;
      (prisma.media as any).update = origUpdate;
      deleteMock.mock.restore();
    }
  });

  it('prevents concurrent View Once requests from consuming the same view twice', async () => {
    const mediaId = crypto.randomUUID();
    const recipientId = crypto.randomUUID();
    const uploaderId = crypto.randomUUID();
    const conversationId = crypto.randomUUID();

    let viewRecorded = false;
    let txLock = Promise.resolve();
    const origTransaction = prisma.$transaction.bind(prisma);

    (prisma as any).$transaction = async (fn: any) => {
      const prev = txLock;
      let release!: () => void;
      txLock = new Promise<void>((r) => {
        release = r;
      });
      await prev;
      try {
        const tx = {
        $queryRaw: async () => [
          {
            id: mediaId,
            uploaderId,
            communityId: null,
            conversationId,
            storageKey: 'media/view-once-1',
            mimeType: 'image/png',
            mediaType: 'IMAGE',
            originalFilename: 'secret.png',
            retentionMode: 'VIEW_ONCE',
            status: 'ACTIVE',
            expiresAt: new Date(Date.now() + 60_000),
          },
        ],
        conversationMember: {
          findUnique: async () => ({ id: 'cm-1', userId: recipientId }),
          count: async () => 1,
        },
        mediaView: {
          findUnique: async () =>
            viewRecorded ? { id: 'mv-1', mediaId, recipientId } : null,
          create: async () => {
            viewRecorded = true;
            return { id: 'mv-1', mediaId, recipientId };
          },
          count: async () => 1,
        },
        media: {
          update: async () => ({}),
        },
      };
      return await fn(tx);
      } finally {
        release();
      }
    };

    const presignGetMock = mock.method(
      objectStorage,
      'getPresignedDownloadUrl',
      async () => 'https://r2.example.com/signed-once'
    );

    try {
      const [r1, r2] = await Promise.allSettled([
        consumeViewOnceMedia(recipientId, mediaId),
        consumeViewOnceMedia(recipientId, mediaId),
      ]);

      const fulfilled = [r1, r2].filter((r) => r.status === 'fulfilled');
      const rejected = [r1, r2].filter((r) => r.status === 'rejected');

      assert.equal(fulfilled.length, 1);
      assert.equal(rejected.length, 1);
    } finally {
      (prisma as any).$transaction = origTransaction;
      presignGetMock.mock.restore();
    }
  });
});
