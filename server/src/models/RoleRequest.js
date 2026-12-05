import mongoose from 'mongoose';

const roleRequestSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    currentRole: { type: String, enum: ['Admin', 'Manager', 'Member'], required: true },
    requestedRole: { type: String, enum: ['Manager'], required: true },
    reason: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending', index: true },
    requestedAt: { type: Date, default: Date.now, index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    adminComment: { type: String, trim: true, maxlength: 1000, default: '' },
    isDemo: { type: Boolean, default: false, index: true },
    workspaceId: { type: String, default: null, index: true },
  },
  { timestamps: true }
);

roleRequestSchema.index({ userId: 1, status: 1 });

export const RoleRequest = mongoose.model('RoleRequest', roleRequestSchema);
