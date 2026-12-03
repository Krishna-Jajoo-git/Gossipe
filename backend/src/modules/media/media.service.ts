import {
  DeletionStatus,
  MediaStatus,
  MediaType,
  MemberStatus,
  RetentionMode,
} from '@prisma/client';
import crypto from 'crypto';
import FileType from 'file-type';
import sharp from 'sharp';
import { env } from '../../config/env';
import { prisma } from '../../config/prisma';
import { objectStorage } from '../../config/r2';
import {
  BadRequestError,
  ForbiddenError,
  GoneError,
  NotFoundError,
  TooManyRequestsError,
} from '../../utils/errors';

const ALLOWED_MIME_TYPES: Record<MediaType, string[]> = {
  IMAGE: ['image/jpeg', 'image/png', 'image/webp'],
  VIDEO: ['video/mp4', 'video/webm'],
  AUDIO: ['audio/mpeg', 'audio/mp4', 'audio/webm', 'audio/ogg', 'audio/wav', 'audio/x-wav'],
  DOCUMENT: ['application/pdf'],
};

const MAX_FILE_SIZE: Record<MediaType, number> = {
  IMAGE: 10 * 1024 * 1024,
  VIDEO: 50 * 1024 * 1024,
  AUDIO: 15 * 1024 * 1024,
  DOCUMENT: 15 * 1024 * 1024,
};

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'upload';
}

async function assertUserCanAccessMediaContext(
  userId: string,
  communityId: string | null,
  conversationId: string | null
) {
  if (communityId) {
    const member = await prisma.communityMember.findUnique({
      where: { userId_communityId: { userId, communityId } },
    });
    if (!member || member.status === MemberStatus.BANNED) {
      throw new ForbiddenError('Not authorized to access media in this community');
    }
    return;
  }

  if (conversationId) {
    const convMember = await prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
    });
    if (!convMember) {
      throw new ForbiddenError('Not authorized to access media in this conversation');
    }
    return;
  }

  throw new ForbiddenError('Media has no valid scope');
}

export async function createPresignedUpload(
  userId: string,
  input: {
    mediaType: MediaType;
    mimeType: string;
    fileSize: number;
    originalFilename: string;
    retentionMode: RetentionMode;
    communityId?: string;
    conversationId?: string;
    contentHash?: string;
  }
) {
  if (!input.communityId && !input.conversationId) {
    throw new BadRequestError('Either communityId or conversationId is required');
  }
  if (input.communityId && input.conversationId) {
    throw new BadRequestError('Provide only one of communityId or conversationId');
  }

  if (
    input.retentionMode === RetentionMode.VIEW_ONCE &&
    input.mediaType === MediaType.DOCUMENT
  ) {
    throw new BadRequestError('View Once is supported only for images, video, and audio');
  }

  const allowedMimes = ALLOWED_MIME_TYPES[input.mediaType];
  if (!allowedMimes.includes(input.mimeType)) {
    throw new BadRequestError(
      `Unsupported MIME type ${input.mimeType} for ${input.mediaType}`,
      'UNSUPPORTED_MIME'
    );
  }

  const maxSize = MAX_FILE_SIZE[input.mediaType];
  if (input.fileSize > maxSize) {
    throw new BadRequestError(
      `File exceeds maximum allowed size of ${Math.round(maxSize / (1024 * 1024))}MB`,
      'FILE_TOO_LARGE'
    );
  }

  await assertUserCanAccessMediaContext(
    userId,
    input.communityId ?? null,
    input.conversationId ?? null
  );

  // Daily upload quota check
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const recentUploads = await prisma.media.count({
    where: { uploaderId: userId, uploadedAt: { gte: since } },
  });
  if (recentUploads >= env.MEDIA_MAX_DAILY_UPLOADS_PER_USER) {
    throw new TooManyRequestsError('Daily media upload quota reached');
  }

  const storageKey = `media/${crypto.randomUUID()}`;
  const expiresAt = new Date(Date.now() + env.MEDIA_RETENTION_HOURS * 60 * 60 * 1000);

  const media = await prisma.media.create({
    data: {
      uploaderId: userId,
      communityId: input.communityId || null,
      conversationId: input.conversationId || null,
      storageKey,
      mediaType: input.mediaType,
      mimeType: input.mimeType,
      fileSize: input.fileSize,
      originalFilename: sanitizeFilename(input.originalFilename),
      contentHash: input.contentHash || null,
      retentionMode: input.retentionMode,
      status: MediaStatus.PENDING,
      deletionStatus: DeletionStatus.NONE,
      expiresAt,
    },
  });

  const uploadUrl = await objectStorage.getPresignedUploadUrl({
    key: storageKey,
    mimeType: input.mimeType,
    contentLength: input.fileSize,
    expiresInSeconds: 300,
  });

  return {
    mediaId: media.id,
    uploadUrl,
    isRemoteStorage: objectStorage.isRemote,
    expiresAt: media.expiresAt,
  };
}

export async function confirmMediaUpload(userId: string, mediaId: string) {
  const media = await prisma.media.findUnique({ where: { id: mediaId } });
  if (!media) throw new NotFoundError('Media record not found');
  if (media.uploaderId !== userId) {
    throw new ForbiddenError('You do not own this upload');
  }
  if (media.status === MediaStatus.ACTIVE) {
    return {
      id: media.id,
      status: media.status,
      mediaType: media.mediaType,
      mimeType: media.mimeType,
      fileSize: media.fileSize,
      retentionMode: media.retentionMode,
      expiresAt: media.expiresAt,
    };
  }

  const head = await objectStorage.headObject(media.storageKey);
  if (!head.exists) {
    throw new BadRequestError('Uploaded object not found in storage');
  }

  // Magic-byte file signature check
  const headerBytes = await objectStorage.getHeaderBytes(media.storageKey, 64);
  if (headerBytes && headerBytes.length > 0) {
    const detected = await FileType.fromBuffer(headerBytes);
    if (detected) {
      const allowed = ALLOWED_MIME_TYPES[media.mediaType];
      const isWebmOrMp4 =
        (media.mimeType.includes('webm') && detected.mime.includes('webm')) ||
        (media.mimeType.includes('mp4') && detected.mime.includes('mp4'));
      if (!allowed.includes(detected.mime) && !isWebmOrMp4) {
        await objectStorage.deleteObject(media.storageKey).catch(() => {});
        await prisma.media.update({
          where: { id: media.id },
          data: { status: MediaStatus.DELETED, deletionStatus: DeletionStatus.DELETED, deletedAt: new Date() },
        });
        throw new BadRequestError(
          `File signature (${detected.mime}) does not match declared type`,
          'INVALID_FILE_SIGNATURE'
        );
      }
    }
  }

  // Optional thumbnail generation for local images
  let thumbnailKey: string | null = null;
  if (media.mediaType === MediaType.IMAGE && !objectStorage.isRemote) {
    try {
      const fs = await import('fs/promises');
      const rawBuf = await fs.readFile(objectStorage.getLocalFilePath(media.storageKey));
      const thumbBuf = await sharp(rawBuf)
        .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 75 })
        .toBuffer();
      thumbnailKey = `thumb/${crypto.randomUUID()}.webp`;
      await objectStorage.putBuffer(thumbnailKey, thumbBuf, 'image/webp');
    } catch {
      thumbnailKey = null;
    }
  }

  const updated = await prisma.media.update({
    where: { id: media.id },
    data: {
      status: MediaStatus.ACTIVE,
      fileSize: head.contentLength ?? media.fileSize,
      thumbnailKey,
    },
  });

  return {
    id: updated.id,
    status: updated.status,
    mediaType: updated.mediaType,
    mimeType: updated.mimeType,
    fileSize: updated.fileSize,
    retentionMode: updated.retentionMode,
    expiresAt: updated.expiresAt,
  };
}

export async function getNormalMediaAccessUrl(
  userId: string,
  mediaId: string,
  disposition: 'inline' | 'attachment'
) {
  const media = await prisma.media.findUnique({ where: { id: mediaId } });
  if (!media) throw new NotFoundError('Media not found');

  await assertUserCanAccessMediaContext(userId, media.communityId, media.conversationId);

  if (media.retentionMode === RetentionMode.VIEW_ONCE) {
    throw new ForbiddenError('View Once media must be accessed via the view-once endpoint');
  }

  if (
    media.status === MediaStatus.EXPIRED ||
    media.status === MediaStatus.DELETED ||
    media.expiresAt <= new Date()
  ) {
    throw new GoneError('Media has expired and is no longer available');
  }

  const url = await objectStorage.getPresignedDownloadUrl({
    key: media.storageKey,
    expiresInSeconds: 120,
    disposition,
    filename: media.originalFilename,
  });

  return {
    url,
    mimeType: media.mimeType,
    mediaType: media.mediaType,
    originalFilename: media.originalFilename,
    expiresAt: media.expiresAt,
  };
}

export async function consumeViewOnceMedia(userId: string, mediaId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      Array<{
        id: string;
        uploaderId: string;
        communityId: string | null;
        conversationId: string | null;
        storageKey: string;
        mimeType: string;
        mediaType: MediaType;
        originalFilename: string;
        retentionMode: RetentionMode;
        status: MediaStatus;
        expiresAt: Date;
      }>
    >`SELECT id, "uploaderId", "communityId", "conversationId", "storageKey", "mimeType", "mediaType", "originalFilename", "retentionMode", status, "expiresAt"
      FROM "Media"
      WHERE id = ${mediaId}::uuid
      FOR UPDATE`;

    const media = rows[0];
    if (!media) throw new NotFoundError('Media not found');

    if (media.retentionMode !== RetentionMode.VIEW_ONCE) {
      throw new BadRequestError('Media is not configured as View Once');
    }

    if (
      media.status === MediaStatus.EXPIRED ||
      media.status === MediaStatus.DELETED ||
      media.expiresAt <= new Date()
    ) {
      throw new GoneError('This View Once media has expired');
    }

    if (media.communityId) {
      const member = await tx.communityMember.findUnique({
        where: { userId_communityId: { userId, communityId: media.communityId } },
      });
      if (!member || member.status === MemberStatus.BANNED) {
        throw new ForbiddenError('Not authorized to view this media');
      }
    } else if (media.conversationId) {
      const convMember = await tx.conversationMember.findUnique({
        where: { conversationId_userId: { conversationId: media.conversationId, userId } },
      });
      if (!convMember) {
        throw new ForbiddenError('Not authorized to view this media');
      }
    } else {
      throw new ForbiddenError('Invalid media scope');
    }

    const existingView = await tx.mediaView.findUnique({
      where: { mediaId_recipientId: { mediaId, recipientId: userId } },
    });
    if (existingView) {
      throw new GoneError('You have already viewed this View Once media');
    }

    await tx.mediaView.create({
      data: { mediaId, recipientId: userId },
    });

    // Check if all eligible recipients have now viewed this media
    let eligibleRecipientsCount = 0;
    if (media.conversationId) {
      eligibleRecipientsCount = await tx.conversationMember.count({
        where: {
          conversationId: media.conversationId,
          userId: { not: media.uploaderId },
        },
      });
    } else if (media.communityId) {
      eligibleRecipientsCount = await tx.communityMember.count({
        where: {
          communityId: media.communityId,
          status: { not: MemberStatus.BANNED },
          userId: { not: media.uploaderId },
        },
      });
    }

    const totalViews = await tx.mediaView.count({
      where: { mediaId, recipientId: { not: media.uploaderId } },
    });

    if (eligibleRecipientsCount > 0 && totalViews >= eligibleRecipientsCount) {
      await tx.media.update({
        where: { id: mediaId },
        data: {
          expiresAt: new Date(Date.now() + 65 * 1000),
          deletionStatus: DeletionStatus.PENDING,
        },
      });
    }

    return media;
  });

  const url = await objectStorage.getPresignedDownloadUrl({
    key: result.storageKey,
    expiresInSeconds: 60,
    disposition: 'inline',
    filename: result.originalFilename,
  });

  return {
    url,
    mimeType: result.mimeType,
    mediaType: result.mediaType,
    originalFilename: result.originalFilename,
    warning:
      'View Once prevents re-opening inside Gossipe, but does not prevent screenshots or external camera capture.',
  };
}

export async function getAdminMediaStats() {
  const now = new Date();
  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    totalObjects,
    storageAgg,
    uploadedLast24h,
    expiredCount,
    pendingDeletionCount,
    failedDeletionCount,
  ] = await Promise.all([
    prisma.media.count({ where: { status: { not: MediaStatus.PENDING } } }),
    prisma.media.aggregate({
      where: { status: MediaStatus.ACTIVE },
      _sum: { fileSize: true },
    }),
    prisma.media.count({
      where: { uploadedAt: { gte: oneDayAgo }, status: { not: MediaStatus.PENDING } },
    }),
    prisma.media.count({
      where: {
        OR: [
          { status: MediaStatus.EXPIRED },
          { status: MediaStatus.DELETED },
          { expiresAt: { lte: now } },
        ],
      },
    }),
    prisma.media.count({
      where: {
        expiresAt: { lte: now },
        deletionStatus: { in: [DeletionStatus.NONE, DeletionStatus.PENDING] },
      },
    }),
    prisma.media.count({
      where: { deletionStatus: DeletionStatus.FAILED },
    }),
  ]);

  return {
    totalObjects,
    totalStorageBytes: storageAgg._sum.fileSize ?? 0,
    uploadedLast24h,
    expiredCount,
    pendingDeletionCount,
    failedDeletionCount,
  };
}

