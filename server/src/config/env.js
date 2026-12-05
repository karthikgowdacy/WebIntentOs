import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env first, fallback to workspace root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || '',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'webintentos_dev_jwt_secret_change_in_prod'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 18000,
  allowDeterministicFallback: process.env.ALLOW_DETERMINISTIC_FALLBACK === 'true',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  googleRedirectUri:
    process.env.GOOGLE_REDIRECT_URI ||
    (process.env.NODE_ENV === 'production'
      ? 'https://webintentos-6h0h.onrender.com/api/auth/google/callback'
      : 'http://localhost:5000/api/auth/google/callback'),
  clientUrl:
    process.env.CLIENT_URL ||
    (process.env.NODE_ENV === 'production'
      ? 'https://web-intent-os-chi.vercel.app'
      : 'http://localhost:5173'),
  demoAccessEnabled:
    process.env.DEMO_ACCESS_ENABLED
      ? process.env.DEMO_ACCESS_ENABLED === 'true'
      : true,
  demoResetEnabled: process.env.DEMO_RESET_ENABLED === 'true',
  demoWorkspaceId: process.env.DEMO_WORKSPACE_ID || 'webintentos-hackathon-demo',
};
