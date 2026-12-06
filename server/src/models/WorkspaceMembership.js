import mongoose from 'mongoose';

export const MEMBERSHIP_STATUSES = ['pending', 'active', 'rejected', 'suspended'];

const workspaceMembershipSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    workspaceId: { type: String, required: true, index: true },
    role: { type: String, enum: ['Admin', 'Manager', 'Member'], required: true },
    requestedRole: { type: String, enum: ['Manager', 'Member'], default: null },
    status: { type: String, enum: MEMBERSHIP_STATUSES, default: 'pending', index: true },
    requestedAt: { type: Date, default: Date.now },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    reviewComment: { type: String, trim: true, maxlength: 1000, default: '' },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

workspaceMembershipSchema.index({ userId: 1, workspaceId: 1 }, { unique: true });
workspaceMembershipSchema.index({ workspaceId: 1, status: 1 });

export const WorkspaceMembership = mongoose.model('WorkspaceMembership', workspaceMembershipSchema);
