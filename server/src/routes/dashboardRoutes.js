import express from 'express';
import { Project } from '../models/Project.js';
import { Task } from '../models/Task.js';
import { Approval } from '../models/Approval.js';
import { AuditLog } from '../models/AuditLog.js';
import { WorkflowRun } from '../models/WorkflowRun.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/errors.js';
import { getAccessibleProjectIds, isAdmin, isMember } from '../services/rbacService.js';
import { workspaceRecordFilter, workspaceUserFilter } from '../services/workspaceIsolation.js';

const router = express.Router();

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const now = new Date();
    const accessibleProjectIds = await getAccessibleProjectIds(req.user);

    const workspaceFilter = workspaceRecordFilter(req.user);
    const workspaceUsers = workspaceUserFilter(req.user);
    const projectFilter = { ...workspaceFilter, ...(accessibleProjectIds ? { _id: { $in: accessibleProjectIds } } : {}) };
    const taskFilter = { ...workspaceFilter, ...(accessibleProjectIds
      ? isMember(req.user)
        ? { $or: [{ assignedTo: req.user._id }, { projectId: { $in: accessibleProjectIds } }] }
        : { projectId: { $in: accessibleProjectIds } }
      : {}) };
    const approvalFilter = { ...workspaceFilter, ...(isAdmin(req.user) ? { status: 'pending' } : { status: 'pending', requestedBy: req.user._id }) };
    const auditFilter = { ...workspaceFilter, ...(isAdmin(req.user) ? {} : { userId: req.user._id }) };
    const workflowFilter = { ...workspaceFilter, ...(isAdmin(req.user) ? {} : { userId: req.user._id }) };

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    sevenDaysAgo.setHours(0, 0, 0, 0);

    const [
      projects,
      tasks,
      pendingApprovalsList,
      recentActivities,
      recentWorkflows,
      users,
      recentAuditForTrends,
      recentWorkflowsForTrends,
    ] = await Promise.all([
      Project.find(projectFilter).populate('ownerId', 'name email role').sort({ deadline: 1 }),
      Task.find(taskFilter)
        .populate('projectId', 'name status')
        .populate('assignedTo', 'name email role')
        .sort({ dueDate: 1 }),
      Approval.find(approvalFilter)
        .populate('requestedBy', 'name role')
        .sort({ createdAt: -1 })
        .limit(5),
      AuditLog.find(auditFilter).populate('userId', 'name role').sort({ timestamp: -1 }).limit(8),
      WorkflowRun.find(workflowFilter).populate('userId', 'name role').sort({ createdAt: -1 }).limit(6),
      User.find(workspaceUsers).select('name email role department'),
      AuditLog.find({ ...auditFilter, timestamp: { $gte: sevenDaysAgo } }).select('timestamp status'),
      WorkflowRun.find({ ...workflowFilter, createdAt: { $gte: sevenDaysAgo } }).select('createdAt status'),
    ]);

    const pendingApprovalsCount = await Approval.countDocuments(approvalFilter);

    const trendMap = new Map();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      trendMap.set(key, {
        date: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        actions: 0,
        workflows: 0,
      });
    }
    for (const log of recentAuditForTrends) {
      const key = new Date(log.timestamp).toISOString().slice(0, 10);
      if (trendMap.has(key)) trendMap.get(key).actions += 1;
    }
    for (const wf of recentWorkflowsForTrends) {
      const key = new Date(wf.createdAt).toISOString().slice(0, 10);
      if (trendMap.has(key)) trendMap.get(key).workflows += 1;
    }

    const totalProjects = projects.length;
    const activeProjects = projects.filter((p) => p.status === 'active').length;
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
    const overdueTasks = tasks.filter(
      (t) => t.status !== 'Completed' && new Date(t.dueDate) < now
    ).length;

    const statusCounts = {
      Todo: 0,
      'In Progress': 0,
      Completed: 0,
      Blocked: 0,
    };
    for (const t of tasks) {
      if (statusCounts[t.status] !== undefined) statusCounts[t.status] += 1;
    }

    const taskStatusDistribution = Object.entries(statusCounts).map(([name, value]) => ({
      name,
      value,
    }));

    const projectProgress = projects.map((p) => {
      const projTasks = tasks.filter((t) => t.projectId?._id?.toString() === p._id.toString());
      const done = projTasks.filter((t) => t.status === 'Completed').length;
      const computedProgress = projTasks.length > 0 ? Math.round((done / projTasks.length) * 100) : p.progress;
      return {
        id: p._id,
        name: p.name,
        status: p.status,
        priority: p.priority,
        progress: computedProgress,
        totalTasks: projTasks.length,
        completedTasks: done,
        deadline: p.deadline,
      };
    });

    const workloadMap = new Map();
    for (const u of users) {
      workloadMap.set(u._id.toString(), {
        userId: u._id,
        name: u.name.split(' ')[0],
        fullName: u.name,
        role: u.role,
        active: 0,
        completed: 0,
        overdue: 0,
      });
    }
    for (const t of tasks) {
      const uid = t.assignedTo?._id?.toString();
      if (!uid || !workloadMap.has(uid)) continue;
      const entry = workloadMap.get(uid);
      if (t.status === 'Completed') {
        entry.completed += 1;
      } else {
        entry.active += 1;
        if (new Date(t.dueDate) < now) entry.overdue += 1;
      }
    }

    const upcomingDeadlines = tasks
      .filter((t) => t.status !== 'Completed')
      .slice(0, 8)
      .map((t) => ({
        _id: t._id,
        taskNumber: t.taskNumber,
        title: t.title,
        priority: t.priority,
        status: t.status,
        dueDate: t.dueDate,
        isOverdue: new Date(t.dueDate) < now,
        project: t.projectId?.name || 'Unassigned',
        assignee: t.assignedTo?.name || 'Unassigned',
      }));

    res.json({
      success: true,
      data: {
        stats: {
          totalProjects,
          activeProjects,
          totalTasks,
          completedTasks,
          overdueTasks,
          pendingApprovals: pendingApprovalsCount,
        },
        projectProgress,
        taskStatusDistribution,
        teamWorkload: Array.from(workloadMap.values()),
        upcomingDeadlines,
        recentActivities,
        recentWorkflows,
        pendingApprovalsList,
        activityTrends: Array.from(trendMap.values()),
      },
    });
  })
);

export default router;
