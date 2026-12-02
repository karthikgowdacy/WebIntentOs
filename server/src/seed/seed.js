import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { seedDatabase } from './seedData.js';

async function runSeed() {
  try {
    const forceReset = process.argv.includes('--force') || process.env.CONFIRM_PRODUCTION_SEED === 'true';
    const isProduction = env.nodeEnv === 'production';

    if (isProduction && !forceReset) {
      console.log('[Seed] Production environment detected without --force / CONFIRM_PRODUCTION_SEED=true.');
      console.log('[Seed] Running non-destructive seed (skips if users already exist).');
    }

    await connectDB();
    const summary = await seedDatabase({ reset: isProduction ? forceReset : true });
    console.log('[Seed] Database seed result:', summary);
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('[Seed] Failed to seed database:', err);
    process.exit(1);
  }
}

runSeed();
