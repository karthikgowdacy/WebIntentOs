import mongoose from 'mongoose';
import { connectDB, disconnectDB, getDatabaseInfo } from '../config/db.js';

const connectivityCheckSchema = new mongoose.Schema(
  {
    probeId: { type: String, required: true },
    status: { type: String, required: true },
    notes: { type: String, default: '' },
  },
  {
    collection: '_atlas_connectivity_checks',
    timestamps: true,
  }
);

const AtlasConnectivityCheck =
  mongoose.models.AtlasConnectivityCheck ||
  mongoose.model('AtlasConnectivityCheck', connectivityCheckSchema);

async function runVerification() {
  let createdId = null;
  try {
    await connectDB();
    const dbInfo = getDatabaseInfo();

    if (dbInfo.mode !== 'atlas') {
      throw new Error(`Expected persistent Atlas/MongoDB mode, got "${dbInfo.mode}".`);
    }
    if (dbInfo.name !== 'webintentos') {
      throw new Error(`Expected database name "webintentos", got "${dbInfo.name}".`);
    }

    const probeId = `probe_${Date.now()}`;
    const created = await AtlasConnectivityCheck.create({
      probeId,
      status: 'created',
      notes: 'Phase 9 temporary Atlas connectivity verification record',
    });
    createdId = created._id;

    const fetched = await AtlasConnectivityCheck.findById(createdId);
    if (!fetched || fetched.probeId !== probeId) {
      throw new Error('Failed to retrieve temporary connectivity test record from Atlas.');
    }

    const updated = await AtlasConnectivityCheck.findByIdAndUpdate(
      createdId,
      { status: 'verified', notes: 'Updated cleanly on MongoDB Atlas' },
      { new: true }
    );
    if (!updated || updated.status !== 'verified') {
      throw new Error('Failed to update temporary connectivity test record on Atlas.');
    }

    await AtlasConnectivityCheck.deleteOne({ _id: createdId });
    const afterDelete = await AtlasConnectivityCheck.findById(createdId);
    if (afterDelete) {
      throw new Error('Failed to remove temporary connectivity test record after check.');
    }
    createdId = null;

    console.log('[Atlas Verification] PASSED:', {
      database: dbInfo.name,
      mode: dbInfo.mode,
      operationsVerified: ['connect', 'create', 'read', 'update', 'delete'],
    });
    await disconnectDB();
    process.exit(0);
  } catch (err) {
    if (createdId) {
      await AtlasConnectivityCheck.deleteOne({ _id: createdId }).catch(() => {});
    }
    console.error('[Atlas Verification] FAILED:', err.message || err);
    await disconnectDB().catch(() => {});
    process.exit(1);
  }
}

runVerification();
