import express from 'express';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { getAccessibleProjectIds, isMember } from '../services/rbacService.js';
import { workspaceRecordFilter, workspaceUserFilter } from '../services/workspaceIsolation.js';

const router = express.Router();
router.use(requireAuth);

function buildDateRangeFilter(daysParam) {
  if (!daysParam || daysParam === 'all') return null;
  const days = Number(daysParam);
  if (!Number.isFinite(days) || days <= 0) return null;
  const start = new Date();
  start.setDate(start.getDate() - days);
  return start;
}

router.get(
  '/overview',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const startDate = buildDateRangeFilter(req.query.days);
    const accessibleIds = await getAccessibleProjectIds(req.user);

    const taskFilter = { ...workspaceRecordFilter(req.user) };
    if (accessibleIds !== null) {
      if (isMember(req.user)) {
        taskFilter.assignedTo = req.user._id;
      } else {
        taskFilter.projectId = { $in: accessibleIds };
      }
    }
    if (startDate) {
      taskFilter.createdAt = { $gte: startDate };
    }

    const tasks = await Task.find(taskFilter).populate('projectId', 'name');

    const totalTasks = tasks.length;
    const completed = tasks.filter((t) => t.status === 'Completed').length;
    const inProgress = tasks.filter((t) => t.status === 'In Progress').length;
    const blocked = tasks.filter((t) => t.status === 'Blocked').length;
    const todo = tasks.filter((t) => t.status === 'Todo').length;
    const overdue = tasks.filter((t) => t.status !== 'Completed' && new Date(t.dueDate) < now).length;

    const priorityBreakdown = ['urgent', 'high', 'medium', 'low'].map((priority) => ({
      priority,
      total: tasks.filter((t) => t.priority === priority).length,
      overdue: tasks.filter(
        (t) => t.priority === priority && t.status !== 'Completed' && new Date(t.dueDate) < now
      ).length,
    }));

    const statusBreakdown = [
      { name: 'Completed', value: completed },
      { name: 'In Progress', value: inProgress },
      { name: 'Todo', value: todo },
      { name: 'Blocked', value: blocked },
    ];

    const overdueByProjectMap = new Map();
    for (const t of tasks) {
      if (t.status === 'Completed' || new Date(t.dueDate) >= now) continue;
      const pName = t.projectId?.name || 'Unassigned';
      overdueByProjectMap.set(pName, (overdueByProjectMap.get(pName) || 0) + 1);
    }

    const completionTrendMap = new Map();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      completionTrendMap.set(key, {
        date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        completed: 0,
        due: 0,
      });
    }
    for (const t of tasks) {
      if (t.completedAt) {
        const cKey = new Date(t.completedAt).toISOString().slice(0, 10);
        if (completionTrendMap.has(cKey)) completionTrendMap.get(cKey).completed += 1;
      }
      if (t.dueDate) {
        const dKey = new Date(t.dueDate).toISOString().slice(0, 10);
        if (completionTrendMap.has(dKey)) completionTrendMap.get(dKey).due += 1;
      }
    }

    res.json({
      success: true,
      data: {
        completionRate: totalTasks > 0 ? Math.round((completed / totalTasks) * 100) : 0,
        totalTasks,
        completed,
        overdue,
        blocked,
        statusBreakdown,
        priorityBreakdown,
        completionTrends: Array.from(completionTrendMap.values()),
        overdueByProject: Array.from(overdueByProjectMap.entries()).map(([project, count]) => ({
          project,
          overdueCount: count,
        })),
      },
    });
  })
);

router.get(
  '/workload',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const accessibleIds = await getAccessibleProjectIds(req.user);

    const taskFilter = { ...workspaceRecordFilter(req.user) };
    if (accessibleIds !== null) {
      if (isMember(req.user)) {
        taskFilter.assignedTo = req.user._id;
      } else {
        taskFilter.projectId = { $in: accessibleIds };
      }
    }

    const workspaceUsers = workspaceUserFilter(req.user);
    const userFilter = isMember(req.user)
      ? { ...workspaceUsers, _id: req.user._id }
      : workspaceUsers;

    const [users, tasks] = await Promise.all([
      User.find(userFilter).select('name email role department jobTitle'),
      Task.find(taskFilter),
    ]);

    const workload = users.map((u) => {
      const uTasks = tasks.filter((t) => t.assignedTo?.toString() === u._id.toString());
      const completed = uTasks.filter((t) => t.status === 'Completed').length;
      const inProgress = uTasks.filter((t) => t.status === 'In Progress').length;
      const todo = uTasks.filter((t) => t.status === 'Todo').length;
      const blocked = uTasks.filter((t) => t.status === 'Blocked').length;
      const overdue = uTasks.filter(
        (t) => t.status !== 'Completed' && new Date(t.dueDate) < now
      ).length;

      return {
        userId: u._id,
        name: u.name,
        shortName: u.name.split(' ')[0],
        role: u.role,
        department: u.department,
        total: uTasks.length,
        active: inProgress + todo + blocked,
        completed,
        inProgress,
        todo,
        blocked,
        overdue,
      };
    });

    res.json({ success: true, data: workload });
  })
);

router.get(
  '/projects',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const accessibleIds = await getAccessibleProjectIds(req.user);
    const projectFilter = accessibleIds !== null
      ? { ...workspaceRecordFilter(req.user), _id: { $in: accessibleIds } }
      : { ...workspaceRecordFilter(req.user) };

    const [projects, tasks] = await Promise.all([
      Project.find(projectFilter).populate('ownerId', 'name role').sort({ deadline: 1 }),
      Task.find(accessibleIds !== null ? { projectId: { $in: accessibleIds } } : {}),
    ]);

    const performance = projects.map((p) => {
      const pTasks = tasks.filter((t) => t.projectId?.toString() === p._id.toString());
      const completed = pTasks.filter((t) => t.status === 'Completed').length;
      const overdue = pTasks.filter(
        (t) => t.status !== 'Completed' && new Date(t.dueDate) < now
      ).length;
      const blocked = pTasks.filter((t) => t.status === 'Blocked').length;
      const daysRemaining = Math.ceil((new Date(p.deadline) - now) / (1000 * 60 * 60 * 24));
      const delayDays = p.status !== 'completed' && daysRemaining < 0 ? Math.abs(daysRemaining) : 0;

      return {
        projectId: p._id,
        name: p.name,
        owner: p.ownerId?.name || 'Unassigned',
        status: p.status,
        priority: p.priority,
        progress: pTasks.length > 0 ? Math.round((completed / pTasks.length) * 100) : p.progress,
        totalTasks: pTasks.length,
        completedTasks: completed,
        overdueTasks: overdue,
        blockedTasks: blocked,
        deadline: p.deadline,
        daysRemaining,
        delayDays,
        isDelayed: delayDays > 0 || overdue > 0,
      };
    });

    res.json({ success: true, data: performance });
  })
);

export default router;
