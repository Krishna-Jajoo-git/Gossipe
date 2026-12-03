import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { initSocketServer } from './sockets';
import { startMediaExpiryWorker } from './workers/mediaExpiry';

async function bootstrap() {
  const app = createApp();
  const server = http.createServer(app);

  initSocketServer(server);
  const expiryTimer = startMediaExpiryWorker(5 * 60 * 1000);

  server.listen(env.PORT, () => {
    console.log(`Gossipe API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = async () => {
    clearInterval(expiryTimer);
    server.close();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('Failed to start Gossipe API:', err);
  process.exit(1);
});

