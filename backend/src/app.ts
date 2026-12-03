import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './modules/auth/auth.routes';
import communitiesRoutes from './modules/communities/communities.routes';
import conversationsRoutes from './modules/conversations/conversations.routes';
import invitationsRoutes from './modules/invitations/invitations.routes';
import mediaRoutes from './modules/media/media.routes';
import messagesRoutes from './modules/messages/messages.routes';
import moderationRoutes from './modules/moderation/moderation.routes';
import usersRoutes from './modules/users/users.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_URL,
      credentials: true,
    })
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, status: 'ok', service: 'gossipe-api' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/communities', communitiesRoutes);
  app.use('/api', invitationsRoutes);
  app.use('/api', messagesRoutes);
  app.use('/api/conversations', conversationsRoutes);
  app.use('/api', moderationRoutes);
  app.use('/api/media', mediaRoutes);

  app.use(errorHandler);

  return app;
}

