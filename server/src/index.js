import http from 'http';
import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { attachSocketServer } from './config/socket.js';
import { createApp } from './app.js';
import { seedDatabase } from './seed/seedData.js';
import { normalizeProductionWorkspaceUsers } from './services/workspaceService.js';

async function bootstrap() {
  if (env.nodeEnv === 'production') {
    if (!env.jwtSecret || env.jwtSecret.length < 16) {
      throw new Error('Production startup aborted: JWT_SECRET must be at least 16 characters.');
    }
    if (env.useInMemoryDb || !env.mongodbUri) {
      throw new Error('Production startup aborted: MONGODB_URI is required and USE_IN_MEMORY_DB cannot be enabled in production.');
    }
  }

  await connectDB();
  try {
    await normalizeProductionWorkspaceUsers();
  } catch (migrationError) {
    console.error('[Startup] Workspace normalization skipped:', migrationError?.message || 'Unknown migration error');
  }

  // Seed automatically ONLY in isolated automated test-memory mode (NODE_ENV=test + USE_IN_MEMORY_DB=true)
  if (env.nodeEnv === 'test' && env.useInMemoryDb) {
    const summary = await seedDatabase({ reset: false });
    console.log('[Seed] Initialized isolated test-memory workspace:', summary);
  }

  const app = createApp();
  const server = http.createServer(app);
  const io = attachSocketServer(server);
  app.set('io', io);

  server.listen(env.port, () => {
    console.log(`[WebIntentOS] Backend running on http://localhost:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`[WebIntentOS] Received ${signal}. Closing server gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Startup Error]', {
    message: err?.message,
    code: err?.code,
    mongodbConfigured: Boolean(env.mongodbUri),
    jwtConfigured: Boolean(env.jwtSecret),
    nodeEnv: env.nodeEnv,
  });
  process.exit(1);
});
