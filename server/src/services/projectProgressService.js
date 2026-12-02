import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';

export async function recalculateProjectProgress(projectId) {
  if (!projectId) return null;
  const tasks = await Task.find({ projectId }).select('status');
  if (tasks.length === 0) {
    return Project.findByIdAndUpdate(projectId, { progress: 0 }, { new: true });
  }
  const completed = tasks.filter((t) => t.status === 'Completed').length;
  const progress = Math.round((completed / tasks.length) * 100);
  return Project.findByIdAndUpdate(projectId, { progress }, { new: true });
}
