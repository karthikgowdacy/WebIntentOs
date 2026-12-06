import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import { env } from './config/env.js';
import { getDatabaseInfo, isDbConnected } from './config/db.js';
import { errorHandler, notFoundHandler } from './utils/errors.js';

import authRoutes from './routes/authRoutes.js';
import userRoutes from './routes/userRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import projectRoutes from './routes/projectRoutes.js';
import taskRoutes from './routes/taskRoutes.js';
import intentRoutes from './routes/intentRoutes.js';
import workflowRoutes from './routes/workflowRoutes.js';
import approvalRoutes from './routes/approvalRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import auditRoutes from './routes/auditRoutes.js';
import roleRequestRoutes from './routes/roleRequestRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import membershipRoutes from './routes/membershipRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = env.clientUrl
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.use(
    cors({
      origin(origin, callback) {
        const normalizedOrigin = origin ? origin.replace(/\/+$/, '') : '';
        if (!origin || allowedOrigins.includes(normalizedOrigin) || env.nodeEnv !== 'production') {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));
  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.nodeEnv === 'production' ? 300 : 2000,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please slow down and try again shortly.',
      },
    },
  });

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.nodeEnv === 'production' ? 30 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'AI_RATE_LIMITED',
        message: 'AI command rate limit exceeded. Wait a few seconds before submitting again.',
      },
    },
  });

  app.use('/api', apiLimiter);
  app.use('/api/intent', aiLimiter);

  app.get('/api/health', (_req, res) => {
    const dbInfo = getDatabaseInfo();
    const isPersistentHealthy = dbInfo.connected && dbInfo.mode === 'atlas';
    const databaseLabel = !dbInfo.connected
      ? 'disconnected'
      : dbInfo.mode === 'test_memory'
      ? 'test_memory'
      : 'connected';

    res.json({
      success: true,
      data: {
        service: 'WebIntentOS API',
        status: isPersistentHealthy ? 'healthy' : 'degraded',
        database: databaseLabel,
        databaseMode: dbInfo.mode,
        databaseName: dbInfo.name,
        geminiConfigured: Boolean(env.geminiApiKey),
        geminiModel: env.geminiModel,
        fallbackEnabled: env.allowDeterministicFallback,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/projects', projectRoutes);
  app.use('/api/tasks', taskRoutes);
  app.use('/api/intent', intentRoutes);
  app.use('/api/workflows', workflowRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/audit', auditRoutes);
  app.use('/api/role-requests', roleRequestRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/memberships', membershipRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
