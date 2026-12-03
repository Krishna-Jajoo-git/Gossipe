import { MemberStatus } from '@prisma/client';
import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { verifyAccessToken } from '../middleware/auth';
import { setIO } from './io';

interface AuthedSocket extends Socket {
  userId?: string;
}

// Track online identity IDs per communityId -> Map<identityId, Set<socketId>>
const communityPresence = new Map<string, Map<string, Set<string>>>();

function getOnlineIdentities(communityId: string): string[] {
  const map = communityPresence.get(communityId);
  if (!map) return [];
  return Array.from(map.entries())
    .filter(([, sockets]) => sockets.size > 0)
    .map(([identityId]) => identityId);
}

export function initSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_URL,
      credentials: true,
    },
  });

  setIO(io);

  io.use((socket: AuthedSocket, next) => {
    try {
      const token =
        (socket.handshake.auth?.token as string | undefined) ||
        (socket.handshake.headers.authorization?.replace('Bearer ', '') as string | undefined);
      if (!token) {
        return next(new Error('Authentication required'));
      }
      const payload = verifyAccessToken(token);
      socket.userId = payload.sub;
      next();
    } catch {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket: AuthedSocket) => {
    const userId = socket.userId!;
    const joinedCommunities = new Map<string, string>(); // communityId -> identityId

    socket.on('community:join', async (communityId: string, ack?: (res: any) => void) => {
      try {
        if (!communityId || typeof communityId !== 'string') {
          ack?.({ ok: false, error: 'Invalid communityId' });
          return;
        }
        const membership = await prisma.communityMember.findUnique({
          where: { userId_communityId: { userId, communityId } },
        });
        if (!membership || membership.status === MemberStatus.BANNED) {
          ack?.({ ok: false, error: 'Forbidden' });
          return;
        }
        const identity = await prisma.anonymousIdentity.findUnique({
          where: { userId_communityId: { userId, communityId } },
          select: { id: true, displayName: true, avatarColor: true },
        });
        if (!identity) {
          ack?.({ ok: false, error: 'Identity missing' });
          return;
        }

        const room = `community:${communityId}`;
        await socket.join(room);
        joinedCommunities.set(communityId, identity.id);

        if (!communityPresence.has(communityId)) {
          communityPresence.set(communityId, new Map());
        }
        const commMap = communityPresence.get(communityId)!;
        if (!commMap.has(identity.id)) {
          commMap.set(identity.id, new Set());
        }
        commMap.get(identity.id)!.add(socket.id);

        const onlineIdentityIds = getOnlineIdentities(communityId);
        io.to(room).emit('presence:update', {
          communityId,
          onlineIdentityIds,
          onlineCount: onlineIdentityIds.length,
        });

        ack?.({ ok: true, onlineIdentityIds });
      } catch {
        ack?.({ ok: false, error: 'Failed to join room' });
      }
    });

    socket.on('community:leave', async (communityId: string) => {
      const room = `community:${communityId}`;
      await socket.leave(room);
      const identityId = joinedCommunities.get(communityId);
      if (identityId) {
        const commMap = communityPresence.get(communityId);
        commMap?.get(identityId)?.delete(socket.id);
        joinedCommunities.delete(communityId);
        const onlineIdentityIds = getOnlineIdentities(communityId);
        io.to(room).emit('presence:update', {
          communityId,
          onlineIdentityIds,
          onlineCount: onlineIdentityIds.length,
        });
      }
    });

    socket.on('conversation:join', async (conversationId: string, ack?: (res: any) => void) => {
      try {
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId, userId } },
        });
        if (!member) {
          ack?.({ ok: false, error: 'Forbidden' });
          return;
        }
        await socket.join(`conversation:${conversationId}`);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'Failed to join conversation' });
      }
    });

    socket.on('typing:start', async (payload: { communityId?: string; conversationId?: string }) => {
      if (payload.communityId) {
        const identityId = joinedCommunities.get(payload.communityId);
        if (!identityId) return;
        const identity = await prisma.anonymousIdentity.findUnique({
          where: { id: identityId },
          select: { id: true, displayName: true },
        });
        if (identity) {
          socket.to(`community:${payload.communityId}`).emit('typing:update', {
            communityId: payload.communityId,
            identity,
            isTyping: true,
          });
        }
      } else if (payload.conversationId) {
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId: payload.conversationId, userId } },
          include: { identity: { select: { id: true, displayName: true } } },
        });
        if (member) {
          socket.to(`conversation:${payload.conversationId}`).emit('typing:update', {
            conversationId: payload.conversationId,
            identity: member.identity,
            isTyping: true,
          });
        }
      }
    });

    socket.on('typing:stop', async (payload: { communityId?: string; conversationId?: string }) => {
      if (payload.communityId) {
        const identityId = joinedCommunities.get(payload.communityId);
        if (!identityId) return;
        socket.to(`community:${payload.communityId}`).emit('typing:update', {
          communityId: payload.communityId,
          identity: { id: identityId },
          isTyping: false,
        });
      } else if (payload.conversationId) {
        const member = await prisma.conversationMember.findUnique({
          where: { conversationId_userId: { conversationId: payload.conversationId, userId } },
          select: { identityId: true },
        });
        if (member) {
          socket.to(`conversation:${payload.conversationId}`).emit('typing:update', {
            conversationId: payload.conversationId,
            identity: { id: member.identityId },
            isTyping: false,
          });
        }
      }
    });

    socket.on('disconnect', () => {
      for (const [communityId, identityId] of joinedCommunities.entries()) {
        const commMap = communityPresence.get(communityId);
        commMap?.get(identityId)?.delete(socket.id);
        const onlineIdentityIds = getOnlineIdentities(communityId);
        io.to(`community:${communityId}`).emit('presence:update', {
          communityId,
          onlineIdentityIds,
          onlineCount: onlineIdentityIds.length,
        });
      }
      joinedCommunities.clear();
    });
  });

  return io;
}

