import { DeletionStatus, MediaStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { objectStorage } from '../config/r2';

let isRunning = false;

export async function runMediaExpirySweep(): Promise<{
  processed: number;
  deleted: number;
  failed: number;
}> {
  if (isRunning) {
    return { processed: 0, deleted: 0, failed: 0 };
  }
  isRunning = true;

  let processed = 0;
  let deleted = 0;
  let failed = 0;

  try {
    const now = new Date();
    const expiredBatch = await prisma.media.findMany({
      where: {
        expiresAt: { lte: now },
        deletionStatus: {
          in: [DeletionStatus.NONE, DeletionStatus.PENDING, DeletionStatus.FAILED],
        },
        retryCount: { lt: 5 },
      },
      take: 50,
      orderBy: { expiresAt: 'asc' },
    });

    for (const item of expiredBatch) {
      processed += 1;
      try {
        await objectStorage.deleteObject(item.storageKey);
        if (item.thumbnailKey) {
          await objectStorage.deleteObject(item.thumbnailKey);
        }

        await prisma.media.update({
          where: { id: item.id },
          data: {
            status: MediaStatus.EXPIRED,
            deletionStatus: DeletionStatus.DELETED,
            deletedAt: new Date(),
            lastError: null,
          },
        });
        deleted += 1;
      } catch (err) {
        failed += 1;
        await prisma.media.update({
          where: { id: item.id },
          data: {
            status: MediaStatus.EXPIRED,
            deletionStatus: DeletionStatus.FAILED,
            retryCount: { increment: 1 },
            lastError: err instanceof Error ? err.message : String(err),
          },
        });
        console.error(`[MediaExpiryWorker] Failed to delete media ${item.id}:`, err);
      }
    }

    if (processed > 0) {
      console.log(
        `[MediaExpiryWorker] Sweep complete: processed=${processed}, deleted=${deleted}, failed=${failed}`
      );
    }
    return { processed, deleted, failed };
  } finally {
    isRunning = false;
  }
}

export function startMediaExpiryWorker(intervalMs = 5 * 60 * 1000): NodeJS.Timeout {
  runMediaExpirySweep().catch((err) =>
    console.error('[MediaExpiryWorker] Initial sweep error:', err)
  );
  return setInterval(() => {
    runMediaExpirySweep().catch((err) =>
      console.error('[MediaExpiryWorker] Scheduled sweep error:', err)
    );
  }, intervalMs);
}

