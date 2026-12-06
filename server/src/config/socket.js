import { Server as SocketIOServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from './env.js';
import { User } from '../models/User.js';

export function attachSocketServer(httpServer) {
  const allowedOrigins = env.clientUrl
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: env.nodeEnv === 'production' ? allowedOrigins : true,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error('Authentication token required for WebSocket connection'));
    }
    try {
      const claims = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(claims.sub).select('name email role status isDemo workspaceId');
      if (!user || user.status !== 'active') {
        return next(new Error('User account not found or inactive'));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid or expired WebSocket authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const workspaceId = socket.user.isDemo
      ? socket.user.workspaceId
      : 'webintentos-company';
    socket.join(`workspace:${workspaceId}`);
    socket.join(`user:${socket.user._id.toString()}`);
    if (socket.user.role === 'Admin') socket.join(`role:Admin:${workspaceId}`);

    socket.on('presence:heartbeat', () => {
      io.to(`workspace:${workspaceId}`).emit('presence:update', {
        userId: socket.user._id,
        name: socket.user.name,
        status: 'online',
        timestamp: new Date().toISOString(),
      });
    });

    socket.on('disconnect', () => {
      io.to(`workspace:${workspaceId}`).emit('presence:update', {
        userId: socket.user._id,
        name: socket.user.name,
        status: 'offline',
        timestamp: new Date().toISOString(),
      });
    });
  });

  return io;
}
