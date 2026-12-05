import mongoose from 'mongoose';

const workflowStepSchema = new mongoose.Schema(
  {
    stepIndex: { type: Number, required: true },
    stage: {
      type: String,
      enum: [
        'Intent Received',
        'Intent Understood',
        'Workflow Generated',
        'Permissions Validated',
        'Awaiting Approval',
        'Executing',
        'Verifying',
        'Completed',
        'Failed',
        'Needs Clarification',
      ],
      required: true,
    },
    name: { type: String, required: true },
    description: { type: String, default: '' },
    tool: { type: String, default: null },
    arguments: { type: mongoose.Schema.Types.Mixed, default: null },
    isWriteOperation: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'awaiting_approval', 'completed', 'failed', 'skipped', 'needs_clarification'],
      default: 'pending',
    },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    error: { type: String, default: null },
  },
  { _id: false }
);

const workflowRunSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    originalCommand: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    interpretedIntent: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    interpretationSource: {
      type: String,
      enum: ['gemini', 'rule_fallback'],
      default: 'gemini',
    },
    executionPlan: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    steps: {
      type: [workflowStepSchema],
      default: [],
    },
    currentStage: {
      type: String,
      default: 'Intent Received',
    },
    status: {
      type: String,
      enum: [
        'planned',
        'awaiting_approval',
        'executing',
        'completed',
        'partial_failure',
        'failed',
        'needs_clarification',
        'rejected',
      ],
      default: 'planned',
      index: true,
    },
    requiresApproval: {
      type: Boolean,
      default: false,
    },
    clarificationMessage: {
      type: String,
      default: null,
    },
    dynamicUiType: {
      type: String,
      default: 'generic_result',
    },
    finalResult: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    errorDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    executedOnce: {
      type: Boolean,
      default: false,
    },
    executionLock: {
      type: Boolean,
      default: false,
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

workflowRunSchema.index({ userId: 1, createdAt: -1 });

export const WorkflowRun = mongoose.model('WorkflowRun', workflowRunSchema);
