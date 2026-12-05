import mongoose from 'mongoose';

const approvalSchema = new mongoose.Schema(
  {
    workflowId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WorkflowRun',
      required: true,
      index: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    proposedAction: {
      type: String,
      required: true,
    },
    tool: {
      type: String,
      required: true,
    },
    actionArguments: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    summary: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    targetModel: {
      type: String,
      enum: ['Task', 'Project', 'User', 'None'],
      default: 'None',
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    targetSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    reason: {
      type: String,
      default: 'Sensitive write operation requires explicit human approval.',
    },
    permissionStatus: {
      type: String,
      enum: ['authorized', 'denied', 'requires_admin'],
      default: 'authorized',
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'stale', 'failed'],
      default: 'pending',
      index: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      default: null,
    },
    executionResult: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    isDemo: {
      type: Boolean,
      default: false,
      index: true,
    },
    workspaceId: {
      type: String,
      default: null,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

approvalSchema.index({ status: 1, createdAt: -1 });

export const Approval = mongoose.model('Approval', approvalSchema);
