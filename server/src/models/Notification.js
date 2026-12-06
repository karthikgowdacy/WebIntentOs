import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['role_request_submitted', 'role_request_approved', 'role_request_rejected', 'task_assigned', 'task_updated', 'task_comment', 'project_updated', 'membership_approved', 'membership_rejected', 'login', 'registration'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    read: { type: Boolean, default: false, index: true },
    roleRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'RoleRequest', default: null },
    isDemo: { type: Boolean, default: false, index: true },
    workspaceId: { type: String, default: null, index: true },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);
