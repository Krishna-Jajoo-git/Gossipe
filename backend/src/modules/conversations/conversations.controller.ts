import { NextFunction, Response } from 'express';
import { AuthenticatedRequest } from '../../middleware/auth';
import { getIO } from '../../sockets/io';
import * as conversationsService from './conversations.service';

export async function start(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversation = await conversationsService.startOrGetConversation(
      req.user!.id,
      req.body.communityId,
      req.body.targetIdentityId
    );
    res.status(201).json({ success: true, data: { conversation } });
  } catch (err) {
    next(err);
  }
}

export async function list(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversations = await conversationsService.listUserConversations(req.user!.id);
    res.json({ success: true, data: { conversations } });
  } catch (err) {
    next(err);
  }
}

export async function listMessages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { cursor, limit } = req.query as unknown as { cursor?: string; limit?: number };
    const result = await conversationsService.getConversationMessages(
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

export async function sendMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const conversationId = req.params.id as string;
    const message = await conversationsService.sendConversationMessage(
      req.user!.id,
      conversationId,
      req.body
    );

    const io = getIO();
    if (io) {
      io.to(`conversation:${conversationId}`).emit('message:new', {
        ...message,
        isOwn: false,
      });
    }

    res.status(201).json({ success: true, data: { message } });
  } catch (err) {
    next(err);
  }
}

