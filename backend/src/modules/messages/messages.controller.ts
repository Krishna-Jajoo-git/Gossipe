import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getIO } from '../../sockets/io';
import * as messagesService from './messages.service';

export async function listCommunityMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { cursor, limit } = req.query as unknown as { cursor?: string; limit?: number };
    const result = await messagesService.getCommunityMessages(
      req.user!.id,
      req.params.id as string,
      cursor,
      limit
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function sendCommunityMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const communityId = req.params.id as string;
    const message = await messagesService.createCommunityMessage(
      req.user!.id,
      communityId,
      req.body
    );

    const io = getIO();
    if (io) {
      io.to(`community:${communityId}`).emit('message:new', {
        ...message,
        isOwn: false,
      });
    }

    res.status(201).json({ success: true, data: { message } });
  } catch (err) {
    next(err);
  }
}

export async function edit(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const message = await messagesService.editMessage(
      req.user!.id,
      req.params.id as string,
      req.body.content
    );
    const io = getIO();
    if (io) {
      const room = message.communityId
        ? `community:${message.communityId}`
        : `conversation:${message.conversationId}`;
      io.to(room).emit('message:updated', { ...message, isOwn: false });
    }
    res.json({ success: true, data: { message } });
  } catch (err) {
    next(err);
  }
}

export async function remove(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const message = await messagesService.deleteMessage(req.user!.id, req.params.id as string);
    const io = getIO();
    if (io) {
      const room = message.communityId
        ? `community:${message.communityId}`
        : `conversation:${message.conversationId}`;
      io.to(room).emit('message:deleted', {
        id: message.id,
        communityId: message.communityId,
        conversationId: message.conversationId,
      });
    }
    res.json({ success: true, data: { message } });
  } catch (err) {
    next(err);
  }
}

export async function react(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const message = await messagesService.toggleReaction(
      req.user!.id,
      req.params.id as string,
      req.body.emoji
    );
    const io = getIO();
    if (io) {
      const room = message.communityId
        ? `community:${message.communityId}`
        : `conversation:${message.conversationId}`;
      io.to(room).emit('message:reaction', {
        messageId: message.id,
        reactions: message.reactions,
      });
    }
    res.json({ success: true, data: { message } });
  } catch (err) {
    next(err);
  }
}

