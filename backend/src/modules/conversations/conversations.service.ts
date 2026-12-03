import { MediaStatus, MemberStatus } from '@prisma/client';
import { prisma } from '../../config/prisma';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../utils/errors';
import { formatMessageForViewer } from '../messages/messages.service';

export async function startOrGetConversation(
  userId: string,
  communityId: string,
  targetIdentityId: string
) {
  const myMembership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!myMembership || myMembership.status === MemberStatus.BANNED) {
    throw new ForbiddenError('Not an active member of this community');
  }

  const myIdentity = await prisma.anonymousIdentity.findUnique({
    where: { userId_communityId: { userId, communityId } },
  });
  if (!myIdentity) throw new ForbiddenError('Identity not found');

  const targetIdentity = await prisma.anonymousIdentity.findUnique({
    where: { id: targetIdentityId },
  });
  if (!targetIdentity || targetIdentity.communityId !== communityId) {
    throw new NotFoundError('Recipient anonymous identity not found in this community');
  }
  if (targetIdentity.userId === userId) {
    throw new BadRequestError('Cannot start a direct message with yourself');
  }

  const targetMembership = await prisma.communityMember.findUnique({
    where: { userId_communityId: { userId: targetIdentity.userId, communityId } },
  });
  if (!targetMembership || targetMembership.status === MemberStatus.BANNED) {
    throw new ForbiddenError('Recipient is not an active member of this community');
  }

  const blockExists = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: userId, blockedUserId: targetIdentity.userId },
        { blockerId: targetIdentity.userId, blockedUserId: userId },
      ],
    },
  });
  if (blockExists) {
    throw new ForbiddenError('Cannot message this user due to a block');
  }

  const existingConversations = await prisma.conversation.findMany({
    where: {
      communityId,
      AND: [
        { members: { some: { userId } } },
        { members: { some: { userId: targetIdentity.userId } } },
      ],
    },
    include: {
      members: {
        include: {
          identity: { select: { id: true, displayName: true, avatarColor: true } },
        },
      },
      community: { select: { id: true, name: true } },
    },
  });

  if (existingConversations.length > 0) {
    const conv = existingConversations[0];
    const peer = conv.members.find((m) => m.userId !== userId);
    return {
      id: conv.id,
      community: conv.community,
      peerIdentity: peer?.identity ?? null,
      myIdentity: {
        id: myIdentity.id,
        displayName: myIdentity.displayName,
        avatarColor: myIdentity.avatarColor,
      },
      createdAt: conv.createdAt,
    };
  }

  const created = await prisma.conversation.create({
    data: {
      communityId,
      members: {
        create: [
          { userId, identityId: myIdentity.id },
          { userId: targetIdentity.userId, identityId: targetIdentity.id },
        ],
      },
    },
    include: {
      community: { select: { id: true, name: true } },
    },
  });

  return {
    id: created.id,
    community: created.community,
    peerIdentity: {
      id: targetIdentity.id,
      displayName: targetIdentity.displayName,
      avatarColor: targetIdentity.avatarColor,
    },
    myIdentity: {
      id: myIdentity.id,
      displayName: myIdentity.displayName,
      avatarColor: myIdentity.avatarColor,
    },
    createdAt: created.createdAt,
  };
}

export async function listUserConversations(userId: string) {
  const blocks = await prisma.block.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedUserId: userId }],
    },
  });
  const blockedPartnerIds = new Set(
    blocks.map((b) => (b.blockerId === userId ? b.blockedUserId : b.blockerId))
  );

  const conversations = await prisma.conversation.findMany({
    where: {
      members: { some: { userId } },
    },
    include: {
      community: { select: { id: true, name: true } },
      members: {
        include: {
          identity: { select: { id: true, displayName: true, avatarColor: true } },
        },
      },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: {
          id: true,
          content: true,
          isDeleted: true,
          createdAt: true,
        },
      },
    },
    orderBy: { updatedAt: 'desc' },
  });

  return conversations.map((conv) => {
    const me = conv.members.find((m) => m.userId === userId);
    const peer = conv.members.find((m) => m.userId !== userId);
    const lastMsg = conv.messages[0] ?? null;
    return {
      id: conv.id,
      community: conv.community,
      myIdentity: me?.identity ?? null,
      peerIdentity: peer?.identity ?? null,
      isBlocked: peer ? blockedPartnerIds.has(peer.userId) : false,
      lastMessage: lastMsg
        ? {
            id: lastMsg.id,
            content: lastMsg.isDeleted ? 'This message was deleted' : lastMsg.content,
            createdAt: lastMsg.createdAt,
          }
        : null,
      updatedAt: conv.updatedAt,
    };
  });
}

export async function getConversationMessages(
  userId: string,
  conversationId: string,
  cursor?: string,
  limit = 40
) {
  const member = await prisma.conversationMember.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
  });
  if (!member) {
    throw new ForbiddenError('You do not have access to this conversation');
  }

  const messages = await prisma.message.findMany({
    where: { conversationId },
    include: {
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
      media: { include: { views: { select: { recipientId: true } } } },
    },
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

export async function sendConversationMessage(
  userId: string,
  conversationId: string,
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

  const conv = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: { members: true },
  });
  if (!conv) throw new NotFoundError('Conversation not found');

  const me = conv.members.find((m) => m.userId === userId);
  if (!me) throw new ForbiddenError('Not a participant in this conversation');

  const peer = conv.members.find((m) => m.userId !== userId);
  if (peer) {
    const block = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedUserId: peer.userId },
          { blockerId: peer.userId, blockedUserId: userId },
        ],
      },
    });
    if (block) {
      throw new ForbiddenError('Cannot send messages to a blocked user');
    }
  }

  if (input.clientMessageId) {
    const duplicate = await prisma.message.findUnique({
      where: { clientMessageId: input.clientMessageId },
      include: {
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
        media: { include: { views: { select: { recipientId: true } } } },
      },
    });
    if (duplicate) return formatMessageForViewer(duplicate, userId);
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
        conversationId,
        senderId: userId,
        identityId: me.identityId,
        replyToId: input.replyToId || null,
        content: input.content,
      },
    });

    if (input.mediaId) {
      await tx.media.update({
        where: { id: input.mediaId },
        data: { messageId: msg.id, conversationId },
      });
    }

    await tx.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });

    return tx.message.findUniqueOrThrow({
      where: { id: msg.id },
      include: {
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
        media: { include: { views: { select: { recipientId: true } } } },
      },
    });
  });

  return formatMessageForViewer(created, userId);
}

