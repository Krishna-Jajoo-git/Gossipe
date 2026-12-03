import { MemberStatus, MediaStatus, RetentionMode } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { env } from '../../config/env';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors';

export interface PublicMessageDTO {
  id: string;
  clientMessageId: string | null;
  communityId: string | null;
  conversationId: string | null;
  content: string;
  isEdited: boolean;
  editedAt: Date | null;
  isDeleted: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  isOwn: boolean;
  identity: {
    id: string;
    displayName: string;
    avatarColor: string;
  };
  replyTo: {
    id: string;
    content: string;
    isDeleted: boolean;
    identity: {
      id: string;
      displayName: string;
      avatarColor: string;
    };
  } | null;
  reactions: Array<{
    emoji: string;
    count: number;
    reactedByMe: boolean;
  }>;
  media: {
    id: string;
    mediaType: string;
    mimeType: string;
    fileSize: number;
    originalFilename: string;
    retentionMode: RetentionMode;
    status: MediaStatus;
    expiresAt: Date;
    hasViewed: boolean;
  } | null;
}

export function formatMessageForViewer(
  msg: any,
  viewerUserId: string
): PublicMessageDTO {
  const reactionMap = new Map<string, { count: number; reactedByMe: boolean }>();
  for (const r of msg.reactions ?? []) {
    const entry = reactionMap.get(r.emoji) ?? { count: 0, reactedByMe: false };
    entry.count += 1;
    if (r.userId === viewerUserId) {
      entry.reactedByMe = true;
    }
    reactionMap.set(r.emoji, entry);
  }

  let mediaDTO: PublicMessageDTO['media'] = null;
  if (msg.media) {
    const isExpired =
      msg.media.status === MediaStatus.EXPIRED ||
      msg.media.status === MediaStatus.DELETED ||
      new Date(msg.media.expiresAt) <= new Date();
    const hasViewed = Array.isArray(msg.media.views)
      ? msg.media.views.some((v: any) => v.recipientId === viewerUserId)
      : false;

    mediaDTO = {
      id: msg.media.id,
      mediaType: msg.media.mediaType,
      mimeType: msg.media.mimeType,
      fileSize: msg.media.fileSize,
      originalFilename: msg.media.originalFilename,
      retentionMode: msg.media.retentionMode,
      status: isExpired ? MediaStatus.EXPIRED : msg.media.status,
      expiresAt: msg.media.expiresAt,
      hasViewed,
    };
  }

  return {
    id: msg.id,
    clientMessageId: msg.clientMessageId,
    communityId: msg.communityId,
    conversationId: msg.conversationId,
    content: msg.isDeleted ? 'This message was deleted' : msg.content,
    isEdited: msg.isEdited,
    editedAt: msg.editedAt,
    isDeleted: msg.isDeleted,
    deletedAt: msg.deletedAt,
    createdAt: msg.createdAt,
    isOwn: msg.senderId === viewerUserId,
    identity: {
      id: msg.identity.id,
      displayName: msg.identity.displayName,
      avatarColor: msg.identity.avatarColor,
    },
    replyTo: msg.replyTo
      ? {
          id: msg.replyTo.id,
          content: msg.replyTo.isDeleted ? 'This message was deleted' : msg.replyTo.content,
          isDeleted: msg.replyTo.isDeleted,
          identity: {
            id: msg.replyTo.identity.id,
            displayName: msg.replyTo.identity.displayName,
            avatarColor: msg.replyTo.identity.avatarColor,
          },
        }
      : null,
    reactions: Array.from(reactionMap.entries()).map(([emoji, data]) => ({
      emoji,
      count: data.count,
      reactedByMe: data.reactedByMe,
    })),
    media: mediaDTO,
  };
}

const MESSAGE_INCLUDE = {
  identity: { select: { id: true, displayName: true, avatarColor: true } },
  replyTo: {
    select: {
      id: true,
      content: true,
      isDeleted: true,
      identity: { select: { id: true, displayName: true, avatarColor: true } },
    },
  },
  reactions: { select: { emoji: true, userId: true } },
  media: {
    include: {
      views: { select: { recipientId: true } },
    },
  },
};

export async function getCommunityMessages(
  userId: string,
  communityId: string,
  cursor?: string,
  limit = 40
) {
  const blocks = await prisma.block.findMany({
    where: { blockerId: userId },
    select: { blockedUserId: true },
  });
  const blockedIds = blocks.map((b) => b.blockedUserId);

  const messages = await prisma.message.findMany({
    where: {
      communityId,
      ...(blockedIds.length > 0 ? { senderId: { notIn: blockedIds } } : {}),
    },
    include: MESSAGE_INCLUDE,
    orderBy: { createdAt: 'desc' },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  const hasMore = messages.length > limit;
  const page = hasMore ? messages.slice(0, limit) : messages;
  const nextCursor = hasMore ? page[page.length - 1].id : null;

  return {
    messages: page.reverse().map((m) => formatMessageForViewer(m, userId)),
    nextCursor,
  };
}

export async function createCommunityMessage(
  userId: string,
  communityId: string,
  input: {
    content: string;
    replyToId?: string | null;
    clientMessageId?: string;
    mediaId?: string;
  }
) {
  if (!input.content && !input.mediaId) {
    throw new BadRequestError('Message must contain text or media');
  }

  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!membership || membership.status === MemberStatus.BANNED) {
    throw new ForbiddenError('Not an active member of this community');
  }
  if (
    membership.status === MemberStatus.MUTED &&
    (!membership.mutedUntil || membership.mutedUntil > new Date())
  ) {
    throw new ForbiddenError('You are currently muted in this community');
  }

  if (input.clientMessageId) {
    const duplicate = await prisma.message.findUnique({
      where: { clientMessageId: input.clientMessageId },
      include: MESSAGE_INCLUDE,
    });
    if (duplicate) {
      return formatMessageForViewer(duplicate, userId);
    }
  }

  const identity = await prisma.anonymousIdentity.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!identity) {
    throw new ForbiddenError('Anonymous identity missing');
  }

  if (input.replyToId) {
    const target = await prisma.message.findUnique({
      where: { id: input.replyToId },
      select: { communityId: true },
    });
    if (!target || target.communityId !== communityId) {
      throw new BadRequestError('Reply target message not found in this community');
    }
  }

  const created = await prisma.$transaction(async (tx) => {
    if (input.mediaId) {
      const media = await tx.media.findUnique({ where: { id: input.mediaId } });
      if (!media || media.uploaderId !== userId || media.status !== MediaStatus.ACTIVE) {
        throw new BadRequestError('Invalid or unconfirmed media attachment');
      }
      if (media.messageId) {
        throw new BadRequestError('Media is already attached to a message');
      }
    }

    const msg = await tx.message.create({
      data: {
        clientMessageId: input.clientMessageId || null,
        communityId,
        senderId: userId,
        identityId: identity.id,
        replyToId: input.replyToId || null,
        content: input.content,
      },
    });

    if (input.mediaId) {
      await tx.media.update({
        where: { id: input.mediaId },
        data: { messageId: msg.id, communityId },
      });
    }

    return tx.message.findUniqueOrThrow({
      where: { id: msg.id },
      include: MESSAGE_INCLUDE,
    });
  });

  return formatMessageForViewer(created, userId);
}

export async function editMessage(userId: string, messageId: string, content: string) {
  const message = await prisma.message.findUnique({ where: { id: messageId } });
  if (!message) throw new NotFoundError('Message not found');
  if (message.senderId !== userId) {
    throw new ForbiddenError('You can only edit your own messages');
  }
  if (message.isDeleted) {
    throw new BadRequestError('Cannot edit a deleted message');
  }

  const windowMs = env.MEDIA_EDIT_WINDOW_MINUTES * 60 * 1000;
  if (Date.now() - message.createdAt.getTime() > windowMs) {
    throw new BadRequestError(
      `Messages can only be edited within ${env.MEDIA_EDIT_WINDOW_MINUTES} minutes`
    );
  }

  const updated = await prisma.message.update({
    where: { id: messageId },
    data: { content, isEdited: true, editedAt: new Date() },
    include: MESSAGE_INCLUDE,
  });

  return formatMessageForViewer(updated, userId);
}

export async function deleteMessage(userId: string, messageId: string) {
  const message = await prisma.message.findUnique({ where: { id: messageId } });
  if (!message) throw new NotFoundError('Message not found');

  let canModerate = false;
  if (message.communityId && message.senderId !== userId) {
    const membership = await prisma.communityMember.findUnique({
      where: { userId_communityId: { userId, communityId: message.communityId } },
    });
    if (membership && (membership.role === 'ADMIN' || membership.role === 'MODERATOR')) {
      canModerate = true;
    }
  }

  if (message.senderId !== userId && !canModerate) {
    throw new ForbiddenError('Not authorized to delete this message');
  }

  const updated = await prisma.message.update({
    where: { id: messageId },
    data: { isDeleted: true, deletedAt: new Date(), content: '' },
    include: MESSAGE_INCLUDE,
  });

  return formatMessageForViewer(updated, userId);
}

export async function toggleReaction(userId: string, messageId: string, emoji: string) {
  const message = await prisma.message.findUnique({
    where: { id: messageId },
    select: { id: true, communityId: true, conversationId: true, isDeleted: true },
  });
  if (!message || message.isDeleted) {
    throw new NotFoundError('Message not found');
  }

  let communityId = message.communityId;
  if (!communityId && message.conversationId) {
    const conv = await prisma.conversation.findUnique({
      where: { id: message.conversationId },
      select: { communityId: true },
    });
    communityId = conv?.communityId ?? null;
  }

  if (!communityId) throw new NotFoundError('Community context not found');

  const membership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!membership || membership.status === MemberStatus.BANNED) {
    throw new ForbiddenError('Not authorized to react to this message');
  }

  const identity = await prisma.anonymousIdentity.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!identity) throw new ForbiddenError('Identity not found');

  const existing = await prisma.messageReaction.findUnique({
    where: {
      messageId_userId_emoji: { messageId, userId, emoji },
    },
  });

  if (existing) {
    await prisma.messageReaction.delete({ where: { id: existing.id } });
  } else {
    await prisma.messageReaction.create({
      data: { messageId, userId, identityId: identity.id, emoji },
    });
  }

  const updated = await prisma.message.findUniqueOrThrow({
    where: { id: messageId },
    include: MESSAGE_INCLUDE,
  });

  return formatMessageForViewer(updated, userId);
}

