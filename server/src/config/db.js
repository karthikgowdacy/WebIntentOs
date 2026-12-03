import dns from 'node:dns';
import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;
let pendingConnection = null;
let databaseMode = 'disconnected'; // 'atlas' | 'test_memory' | 'disconnected'
let listenersRegistered = false;

export function redactMongoUri(uri = '') {
  return String(uri).replace(/(mongodb(?:\+srv)?:\/\/)([^:@/]+):([^@/]+)@/i, '$1***:***@');
}

function validateMongoUri(uri) {
  if (!uri || typeof uri !== 'string' || !uri.trim()) {
    throw new Error(
      'MONGODB_URI is required. Add your MongoDB Atlas connection string in server/.env (normal development and production runtime never fall back to in-memory storage).'
    );
  }
  const trimmed = uri.trim();
  if (!/^mongodb(\+srv)?:\/\//i.test(trimmed)) {
    throw new Error(
      'Invalid MONGODB_URI format. Connection string must begin with "mongodb://" or "mongodb+srv://".'
    );
  }
  return trimmed;
}

function extractUriDbName(uri) {
  try {
    const match = uri.match(/^mongodb(?:\+srv)?:\/\/[^/]+\/([^?]*)/i);
    const dbPart = match?.[1]?.trim();
    return dbPart || null;
  } catch {
    return null;
  }
}

async function ensureSrvDnsResolution(uri) {
  const srvMatch = uri.match(/^mongodb\+srv:\/\/(?:[^@]+@)?([^/?]+)/i);
  if (!srvMatch) return;
  const srvName = `_mongodb._tcp.${srvMatch[1]}`;
  try {
    await dns.promises.resolveSrv(srvName);
  } catch (err) {
    if (err?.code === 'ECONNREFUSED' || err?.code === 'ETIMEOUT' || err?.code === 'ESERVFAIL') {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      console.warn('[DB] Switched Node c-ares DNS resolvers to 8.8.8.8 / 1.1.1.1 after SRV lookup error:', err.code);
    }
  }
}

function registerConnectionListeners() {
  if (listenersRegistered) return;
  listenersRegistered = true;

  mongoose.connection.on('error', (err) => {
    console.error('[DB] MongoDB connection error:', redactMongoUri(err?.message || String(err)));
  });

  mongoose.connection.on('disconnected', () => {
    if (databaseMode !== 'disconnected') {
      console.warn(`[DB] Unexpected disconnection from MongoDB (${databaseMode} mode).`);
    }
    databaseMode = 'disconnected';
  });

  mongoose.connection.on('reconnected', () => {
    databaseMode = memoryServer ? 'test_memory' : 'atlas';
    console.log(`[DB] Reconnected to MongoDB (${mongoose.connection.name} via ${databaseMode} mode).`);
  });
}

export async function connectDB({
  uriOverride,
  nodeEnvOverride,
  useInMemoryOverride,
} = {}) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (pendingConnection) {
    return pendingConnection;
  }

  const runConnect = async () => {
    try {
      registerConnectionListeners();

      const activeNodeEnv = nodeEnvOverride ?? env.nodeEnv;
      const useMemoryFlag = useInMemoryOverride ?? env.useInMemoryDb;
      const allowTestMemory = activeNodeEnv === 'test' && useMemoryFlag;
      const rawUri = uriOverride !== undefined ? uriOverride : env.mongodbUri;

      let uri;
      const connectOptions = {
        serverSelectionTimeoutMS: 10000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        maxPoolSize: 20,
      };

      if (allowTestMemory && !rawUri) {
        const { MongoMemoryServer } = await import('mongodb-memory-server');
        memoryServer = await MongoMemoryServer.create();
        uri = memoryServer.getUri();
        databaseMode = 'test_memory';
        console.warn(
          '[DB TEST MODE] Connected to isolated ephemeral in-memory MongoDB (NOT persistent Atlas storage).'
        );
      } else {
        if (useMemoryFlag && activeNodeEnv !== 'test') {
          throw new Error(
            'USE_IN_MEMORY_DB is only permitted when NODE_ENV=test. Normal development and production must connect to persistent MongoDB via MONGODB_URI.'
          );
        }

        uri = validateMongoUri(rawUri);
        await ensureSrvDnsResolution(uri);
        const explicitDbName = extractUriDbName(uri);
        if (!explicitDbName) {
          connectOptions.dbName = 'webintentos';
        }
        databaseMode = 'atlas';
      }

      mongoose.set('strictQuery', true);
      await mongoose.connect(uri, connectOptions);

      if (databaseMode === 'atlas') {
        console.log(
          `[DB] Connected to persistent MongoDB (host: ${mongoose.connection.host}, database: ${mongoose.connection.name})`
        );
      }

      return mongoose.connection;
    } catch (err) {
      databaseMode = 'disconnected';
      if (memoryServer) {
        await memoryServer.stop().catch(() => {});
        memoryServer = null;
      }
      const safeError = new Error(redactMongoUri(err?.message || 'MongoDB connection failed'));
      safeError.cause = err;
      throw safeError;
    }
  };

  pendingConnection = runConnect().finally(() => {
    pendingConnection = null;
  });

  return pendingConnection;
}

export async function disconnectDB() {
  pendingConnection = null;
  databaseMode = 'disconnected';
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDatabaseMode() {
  if (!isDbConnected()) return 'disconnected';
  return databaseMode === 'test_memory' ? 'test_memory' : 'atlas';
}

export function getDatabaseInfo() {
  const mode = getDatabaseMode();
  return {
    connected: mode !== 'disconnected',
    mode,
    name: isDbConnected() ? mongoose.connection.name : null,
    host: isDbConnected() ? mongoose.connection.host : null,
  };
}
