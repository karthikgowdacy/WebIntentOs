import { connectDB, disconnectDB, getDatabaseInfo } from '../config/db.js';
import { seedDatabase } from './seedData.js';

async function runSeed() {
  try {
    const forceReset =
      process.argv.includes('--force') ||
      process.env.CONFIRM_SEED_RESET === 'true' ||
      process.env.CONFIRM_PRODUCTION_SEED === 'true';

    await connectDB();
    const dbInfo = getDatabaseInfo();

    if (!forceReset) {
      console.log(
        `[Seed] Safe seed mode on database "${dbInfo.name}" (${dbInfo.mode}). Existing data will NOT be erased (pass --force or CONFIRM_SEED_RESET=true to reset).`
      );
    }

    const summary = await seedDatabase({ reset: forceReset });
    console.log('[Seed] Database seed result:', { database: dbInfo.name, mode: dbInfo.mode, ...summary });
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    console.error('[Seed] Failed to seed database:', err.message || err);
    await disconnectDB().catch(() => {});
    process.exit(1);
  }
}

runSeed();
