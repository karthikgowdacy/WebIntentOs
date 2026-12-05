import mongoose from 'mongoose';
import { getNextSequence } from './Counter.js';

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const TASK_STATUSES = ['Todo', 'In Progress', 'Completed', 'Blocked'];

const taskSchema = new mongoose.Schema(
  {
    taskNumber: {
      type: Number,
      unique: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: 2,
      maxlength: 180,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: [true, 'Project reference is required'],
      index: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'Todo',
      index: true,
    },
    dueDate: {
      type: Date,
      required: [true, 'Due date is required'],
      index: true,
    },
    completedAt: {
      type: Date,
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

taskSchema.pre('save', async function assignTaskNumber(next) {
  if (this.isNew && !this.taskNumber) {
    this.taskNumber = await getNextSequence('taskNumber');
  }
  if (this.isModified('status')) {
    if (this.status === 'Completed' && !this.completedAt) {
      this.completedAt = new Date();
    } else if (this.status !== 'Completed') {
      this.completedAt = null;
    }
  }
  next();
});

taskSchema.index({ projectId: 1, status: 1 });
taskSchema.index({ assignedTo: 1, dueDate: 1 });

export const Task = mongoose.model('Task', taskSchema);
