import mongoose from 'mongoose';

const taskCommentSchema = new mongoose.Schema(
  {
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: 'Task', required: true, index: true },
    projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 2000 },
    isDemo: { type: Boolean, default: false, index: true },
    workspaceId: { type: String, default: null, index: true },
  },
  { timestamps: true }
);

taskCommentSchema.index({ taskId: 1, createdAt: -1 });

export const TaskComment = mongoose.model('TaskComment', taskCommentSchema);
