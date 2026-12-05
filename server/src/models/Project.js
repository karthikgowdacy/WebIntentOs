import mongoose from 'mongoose';

export const PROJECT_PRIORITIES = ['low', 'medium', 'high', 'critical'];
export const PROJECT_STATUSES = ['planning', 'active', 'on_hold', 'completed', 'archived'];

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Project name is required'],
      trim: true,
      minlength: 2,
      maxlength: 120,
      index: true,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1500,
      default: '',
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    priority: {
      type: String,
      enum: PROJECT_PRIORITIES,
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'active',
      index: true,
    },
    startDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    deadline: {
      type: Date,
      required: [true, 'Project deadline is required'],
      index: true,
    },
    progress: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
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

projectSchema.index({ name: 'text', description: 'text' });

export const Project = mongoose.model('Project', projectSchema);
